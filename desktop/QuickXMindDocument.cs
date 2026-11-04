using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Xml;

namespace YingXu.Desktop
{
    // A separate read-only projection. The source archive is never extracted or saved.
    internal sealed class QuickXMindTopic
    {
        public string id, title, fill, color;
        public List<QuickXMindTopic> children = new List<QuickXMindTopic>();
    }
    internal sealed class QuickXMindSheet
    {
        public string id, title;
        public QuickXMindTopic root;
    }
    internal sealed class QuickXMindPayload
    {
        public string name, kind = "xmind", format, notice;
        public List<QuickXMindSheet> sheets = new List<QuickXMindSheet>();
    }
    internal static class QuickXMindDocument
    {
        internal const int MaximumArchiveBytes = 32 * 1024 * 1024;
        internal const int MaximumContentBytes = 8 * 1024 * 1024;
        internal const int MaximumMembers = 2048, MaximumSheets = 32, MaximumTopics = 4000, MaximumDepth = 64;
        internal const int MaximumTitleCharacters = 4096, MaximumTotalTitleCharacters = 1024 * 1024;
        internal const int MaximumJsonContainers = 50000, MaximumJsonTokens = 100000;
        private sealed class Member { internal uint Crc, Size, Compressed, Offset; internal ushort Method, Flags; }
        private sealed class Budget { internal int Topics, Characters; }
        private static InvalidDataException Invalid(string reason) { return new InvalidDataException(reason + " 原文件未修改，可在映序主工作台或 XMind 中打开。"); }

        internal static bool Supports(string path) { return Path.GetExtension(path).Equals(".xmind", StringComparison.OrdinalIgnoreCase); }
        internal static string Html()
        {
            return QuickReaderDocument.Resource("quick-xmind.html")
                .Replace("/*XMIND_STYLE*/", QuickReaderDocument.Resource("quick-xmind.css"))
                .Replace("/*XMIND_SCRIPTS*/", QuickReaderDocument.Resource("quick-xmind.js"));
        }
        internal static QuickXMindPayload Read(string path)
        {
            path = Hub.ResolveOpenedFilePath(path);
            if (!Supports(path)) throw Invalid("此文件不是 XMind 文档。");
            using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                if (stream.Length > MaximumArchiveBytes) throw Invalid("XMind 文件超过快速阅览的 32 MiB 上限。");
                var members = InspectDirectory(stream);
                using (var archive = new ZipArchive(stream, ZipArchiveMode.Read, true))
                {
                    if (archive.Entries.Count != members.Count) throw Invalid("XMind ZIP 目录不一致。");
                    foreach (var entry in archive.Entries)
                    {
                        Member member;
                        if (!members.TryGetValue(entry.FullName, out member) || entry.Length != member.Size || entry.CompressedLength != member.Compressed)
                            throw Invalid("XMind ZIP 成员信息不一致。");
                    }
                    bool modern = members.ContainsKey("content.json");
                    string filename = modern ? "content.json" : "content.xml";
                    Member content;
                    if (!members.TryGetValue(filename, out content)) throw Invalid("XMind 缺少 content.json 或 content.xml。");
                    if (content.Size == 0 || content.Size > MaximumContentBytes) throw Invalid("XMind 主题内容为空或超过快速阅览的 8 MiB 上限。");
                    byte[] raw;
                    using (var input = archive.GetEntry(filename).Open())
                    using (var output = new MemoryStream())
                    {
                        byte[] chunk = new byte[32768]; int length;
                        while ((length = input.Read(chunk, 0, chunk.Length)) != 0)
                        {
                            if (output.Length + length > MaximumContentBytes || output.Length + length > content.Size) throw Invalid("XMind 主题内容超出声明大小。");
                            output.Write(chunk, 0, length);
                        }
                        raw = output.ToArray();
                    }
                    if (raw.Length != content.Size || Crc32(raw) != content.Crc) throw Invalid("XMind 主题内容校验失败，文件可能已损坏。");
                    var result = modern ? ParseJson(raw) : ParseXml(raw);
                    result.name = Path.GetFileName(path);
                    return result;
                }
            }
        }
        private static uint U32(byte[] b, int p) { return BitConverter.ToUInt32(b, p); }
        private static ushort U16(byte[] b, int p) { return BitConverter.ToUInt16(b, p); }
        private static byte[] Exact(Stream stream, int count)
        {
            byte[] bytes = new byte[count]; int read = 0, n;
            while (read < count && (n = stream.Read(bytes, read, count - read)) > 0) read += n;
            if (read != count) throw Invalid("XMind ZIP 已截断。");
            return bytes;
        }
        private static Dictionary<string, Member> InspectDirectory(Stream stream)
        {
            // Bound the central directory before ZipArchive can allocate one object per entry.
            if (stream.Length < 22) throw Invalid("XMind ZIP 文件不完整。");
            int tailLength = (int)Math.Min(stream.Length, 65557);
            stream.Position = stream.Length - tailLength;
            byte[] tail = Exact(stream, tailLength); int end = -1;
            for (int at = tail.Length - 22; at >= 0; at--)
                if (U32(tail, at) == 0x06054b50 && at + 22 + U16(tail, at + 20) == tail.Length) { end = at; break; }
            if (end < 0) throw Invalid("XMind ZIP 目录缺失。");
            int count = U16(tail, end + 10); uint bytes = U32(tail, end + 12), offset = U32(tail, end + 16);
            long endOffset = stream.Length - tailLength + end;
            if (U16(tail, end + 4) != 0 || U16(tail, end + 6) != 0 || U16(tail, end + 8) != count || count == 65535 || offset == uint.MaxValue || bytes == uint.MaxValue)
                throw Invalid("快速阅览不支持分卷或 ZIP64 XMind。");
            if (count < 1 || count > MaximumMembers || bytes > 4 * 1024 * 1024 || (long)offset + bytes != endOffset)
                throw Invalid("XMind ZIP 成员数量或目录大小超出限制。");
            stream.Position = offset; long total = 0;
            var result = new Dictionary<string, Member>(StringComparer.Ordinal);
            var unique = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            for (int i = 0; i < count; i++)
            {
                byte[] head = Exact(stream, 46);
                if (U32(head, 0) != 0x02014b50) throw Invalid("XMind ZIP 目录已损坏。");
                ushort flags = U16(head, 8), method = U16(head, 10);
                int nameLength = U16(head, 28), extraLength = U16(head, 30), commentLength = U16(head, 32);
                if (nameLength == 0 || nameLength > 1024 || (flags & 0x2041) != 0 || (method != 0 && method != 8) || U16(head, 34) != 0)
                    throw Invalid("XMind ZIP 成员名称、加密或压缩方式不受支持。");
                byte[] nameBytes = Exact(stream, nameLength);
                string name;
                try { name = ((flags & 2048) != 0 ? new UTF8Encoding(false, true) : Encoding.GetEncoding(437)).GetString(nameBytes); }
                catch (DecoderFallbackException) { throw Invalid("XMind ZIP 成员名称编码不正确。"); }
                string canonical = name.Replace('\\', '/');
                if (canonical.StartsWith("/", StringComparison.Ordinal) || canonical.IndexOf(':') >= 0 || canonical.IndexOf('\0') >= 0 || canonical.IndexOf('\\') >= 0 || name != canonical)
                    throw Invalid("XMind ZIP 含不安全的成员路径。");
                foreach (string part in canonical.Split('/')) if (part == ".." || part == ".") throw Invalid("XMind ZIP 含不安全的成员路径。");
                if (!unique.Add(canonical) || ((U32(head, 38) >> 16) & 0xf000) == 0xa000) throw Invalid("XMind ZIP 含重复成员或链接。");
                var member = new Member { Crc = U32(head, 16), Compressed = U32(head, 20), Size = U32(head, 24), Offset = U32(head, 42), Method = method, Flags = flags };
                if (member.Compressed == uint.MaxValue || member.Size == uint.MaxValue || member.Offset == uint.MaxValue || member.Offset >= offset || member.Compressed > MaximumArchiveBytes || member.Size > MaximumArchiveBytes)
                    throw Invalid("XMind ZIP 成员大小或位置不正确。");
                total += member.Size;
                if (total > 64L * 1024 * 1024 || (member.Size > 1024 * 1024 && member.Size > Math.Max(1L, member.Compressed) * 1000))
                    throw Invalid("XMind ZIP 展开量或压缩比超出快速阅览限制。");
                result.Add(name, member);
                if (stream.Position + extraLength + commentLength > endOffset) throw Invalid("XMind ZIP 目录已截断。");
                stream.Position += extraLength + commentLength;
            }
            if (stream.Position != endOffset) throw Invalid("XMind ZIP 目录长度不一致。");
            var offsets = new HashSet<uint>();
            foreach (var pair in result)
            {
                Member member = pair.Value;
                if (!offsets.Add(member.Offset) || (long)member.Offset + 30 > offset) throw Invalid("XMind ZIP 本地成员位置不正确。");
                stream.Position = member.Offset; byte[] local = Exact(stream, 30);
                int nameLength = U16(local, 26), extraLength = U16(local, 28);
                if (U32(local, 0) != 0x04034b50 || U16(local, 6) != member.Flags || U16(local, 8) != member.Method || nameLength < 1 || nameLength > 1024 || stream.Position + nameLength + extraLength + member.Compressed > offset)
                    throw Invalid("XMind ZIP 本地成员头不一致。");
                byte[] nameBytes = Exact(stream, nameLength);
                string name;
                try { name = ((member.Flags & 2048) != 0 ? new UTF8Encoding(false, true) : Encoding.GetEncoding(437)).GetString(nameBytes); }
                catch (DecoderFallbackException) { throw Invalid("XMind ZIP 本地成员名称编码不正确。"); }
                if (name != pair.Key || ((member.Flags & 8) == 0 && (U32(local, 14) != member.Crc || U32(local, 18) != member.Compressed || U32(local, 22) != member.Size)))
                    throw Invalid("XMind ZIP 本地成员名称或大小不一致。");
            }
            stream.Position = 0; return result;
        }
        internal static uint Crc32(byte[] bytes)
        {
            uint crc = 0xffffffff;
            foreach (byte value in bytes) { crc ^= value; for (int bit = 0; bit < 8; bit++) crc = (crc >> 1) ^ ((crc & 1) != 0 ? 0xedb88320u : 0); }
            return ~crc;
        }
        private static Dictionary<string, object> Object(object value) { return value as Dictionary<string, object>; }
        private static object Value(Dictionary<string, object> value, string key) { object found; return value != null && value.TryGetValue(key, out found) ? found : null; }
        private static string Title(object value, Budget budget, string fallback)
        {
            if (value != null && !(value is string)) throw Invalid("XMind 主题标题格式不正确。");
            string text = (string)value ?? fallback;
            if (text.Length > MaximumTitleCharacters || text.IndexOf('\0') >= 0) throw Invalid("XMind 单个主题标题超出快速阅览限制。");
            budget.Characters += text.Length;
            if (budget.Characters > MaximumTotalTitleCharacters) throw Invalid("XMind 主题文本总量超出快速阅览限制。");
            return text;
        }
        private static string Color(object value) { var text = value as string; return text != null && Regex.IsMatch(text, "\\A#[a-fA-F0-9]{6}\\z") ? text : null; }
        private static Dictionary<string, object> Properties(Dictionary<string, object> value) { return Object(Value(value, "properties")); }
        private static QuickXMindTopic JsonTopic(Dictionary<string, object> topic, Dictionary<string, object> theme, Budget budget, int depth, string group)
        {
            if (topic == null) throw Invalid("XMind 主题结构不正确。");
            if (depth >= MaximumDepth || ++budget.Topics > MaximumTopics) throw Invalid("XMind 主题数量或层级超出快速阅览限制。");
            string type = depth == 0 ? "centralTopic" : group == "detached" ? "floatingTopic" : group == "summary" ? "summaryTopic" : depth == 1 ? "mainTopic" : "subTopic";
            var inherited = Properties(Object(Value(theme, type)));
            var own = Properties(Object(Value(topic, "style")));
            var node = new QuickXMindTopic { id = "topic-" + budget.Topics, title = Title(Value(topic, "title"), budget, "（空主题）"),
                fill = Color(Value(own, "svg:fill")) ?? Color(Value(inherited, "svg:fill")),
                color = Color(Value(own, "fo:color")) ?? Color(Value(inherited, "fo:color")) };
            var children = Object(Value(topic, "children"));
            if (Value(topic, "children") != null && children == null) throw Invalid("XMind 子主题结构不正确。");
            foreach (string kind in new[] { "attached", "detached", "summary" })
            {
                object raw = Value(children, kind); if (raw == null) continue;
                var items = raw as IList;
                if (items == null || items.Count > MaximumTopics) throw Invalid("XMind 子主题列表不正确。");
                foreach (object child in items) node.children.Add(JsonTopic(Object(child), theme, budget, depth + 1, kind));
            }
            return node;
        }
        private static QuickXMindPayload ParseJson(byte[] raw)
        {
            string text;
            try { int skip = raw.Length >= 3 && raw[0] == 239 && raw[1] == 187 && raw[2] == 191 ? 3 : 0; text = new UTF8Encoding(false, true).GetString(raw, skip, raw.Length - skip); }
            catch (DecoderFallbackException) { throw Invalid("XMind JSON 必须使用有效的 UTF-8 编码。"); }
            InspectJsonBudget(text);
            IList sheets;
            try { sheets = new JavaScriptSerializer { MaxJsonLength = MaximumContentBytes, RecursionLimit = 256 }.DeserializeObject(text) as IList; }
            catch (ArgumentException) { throw Invalid("XMind JSON 内容或层级无效。"); }
            catch (InvalidOperationException) { throw Invalid("XMind JSON 内容或层级无效。"); }
            if (sheets == null || sheets.Count == 0 || sheets.Count > MaximumSheets) throw Invalid("XMind 画布数量为空或超出 32 个上限。");
            var budget = new Budget();
            var result = new QuickXMindPayload { format = "json", notice = "只读主题导图：显示主题结构、文字和颜色；原始布局、图片、关系线、附件与复杂富文本未完整呈现。原文件保持不变。" };
            foreach (object value in sheets)
            {
                var sheet = Object(value); if (sheet == null) throw Invalid("XMind 画布结构不正确。");
                var item = new QuickXMindSheet { id = "sheet-" + result.sheets.Count, title = Title(Value(sheet, "title"), budget, "画布 " + (result.sheets.Count + 1)) };
                item.root = JsonTopic(Object(Value(sheet, "rootTopic")), Object(Value(sheet, "theme")), budget, 0, "attached");
                result.sheets.Add(item);
            }
            return result;
        }
        private static void InspectJsonBudget(string text)
        {
            // Count structure before JavaScriptSerializer allocates dictionaries/arrays.
            // Brackets, escaped quotes and commas inside titles are plain text, not tokens.
            int depth = 0, containers = 0, tokens = 0;
            bool quoted = false, escaped = false, primitive = false;
            foreach (char c in text)
            {
                if (quoted)
                {
                    if (escaped) escaped = false;
                    else if (c == '\\') escaped = true;
                    else if (c == '"') quoted = false;
                    continue;
                }
                if (c == '"') { quoted = true; primitive = false; tokens++; }
                else if (c == '{' || c == '[') { containers++; depth++; tokens++; primitive = false; }
                else if (c == '}' || c == ']') { depth--; primitive = false; }
                else if (c == ',' || c == ':' || Char.IsWhiteSpace(c)) primitive = false;
                else if (!primitive) { tokens++; primitive = true; }
                if (depth < 0 || depth > 256 || containers > MaximumJsonContainers || tokens > MaximumJsonTokens)
                    throw Invalid("XMind JSON 结构数量或层级超出快速阅览限制。");
            }
            if (quoted || depth != 0) throw Invalid("XMind JSON 内容不完整。");
        }
        private static XmlReaderSettings XmlSettings()
        {
            return new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null,
                MaxCharactersInDocument = MaximumContentBytes, MaxCharactersFromEntities = 0, IgnoreComments = true, IgnoreProcessingInstructions = true };
        }
        private static XmlElement Child(XmlElement parent, string name)
        {
            if (parent != null) foreach (XmlNode child in parent.ChildNodes) { var element = child as XmlElement; if (element != null && element.LocalName == name) return element; }
            return null;
        }
        private static QuickXMindTopic XmlTopic(XmlElement topic, Budget budget, int depth)
        {
            if (topic == null || depth >= MaximumDepth || ++budget.Topics > MaximumTopics) throw Invalid("旧版 XMind 主题结构、数量或层级超出限制。");
            var title = Child(topic, "title");
            var node = new QuickXMindTopic { id = "topic-" + budget.Topics, title = Title(title == null ? null : title.InnerText, budget, "（空主题）") };
            var children = Child(topic, "children");
            if (children != null) foreach (XmlNode rawGroup in children.ChildNodes)
            {
                var group = rawGroup as XmlElement; if (group == null || group.LocalName != "topics") continue;
                foreach (XmlNode rawChild in group.ChildNodes) { var child = rawChild as XmlElement; if (child != null && child.LocalName == "topic") node.children.Add(XmlTopic(child, budget, depth + 1)); }
            }
            return node;
        }
        private static QuickXMindPayload ParseXml(byte[] raw)
        {
            var document = new XmlDocument { XmlResolver = null };
            try
            {
                // Reject extreme nesting/element counts before constructing the document tree.
                using (var input = new MemoryStream(raw)) using (var reader = XmlReader.Create(input, XmlSettings()))
                {
                    int elements = 0;
                    while (reader.Read()) if (reader.Depth > 256 || (reader.NodeType == XmlNodeType.Element && ++elements > 50000)) throw Invalid("旧版 XMind XML 结构超出快速阅览限制。");
                }
                using (var input = new MemoryStream(raw)) using (var reader = XmlReader.Create(input, XmlSettings())) document.Load(reader);
            }
            catch (XmlException) { throw Invalid("旧版 XMind XML 无效；不允许 DTD 或外部实体。"); }
            if (document.DocumentElement == null || document.DocumentElement.LocalName != "xmap-content") throw Invalid("旧版 XMind 缺少主题文档。");
            var budget = new Budget();
            var result = new QuickXMindPayload { format = "xml", notice = "旧版 XML XMind 仅预览主题结构和文字；原始样式、图片、关系与富文本未呈现。原文件保持不变。" };
            foreach (XmlNode rawSheet in document.DocumentElement.ChildNodes)
            {
                var sheet = rawSheet as XmlElement; if (sheet == null || sheet.LocalName != "sheet") continue;
                if (result.sheets.Count >= MaximumSheets) throw Invalid("旧版 XMind 画布超过 32 个上限。");
                var title = Child(sheet, "title");
                result.sheets.Add(new QuickXMindSheet { id = "sheet-" + result.sheets.Count, title = Title(title == null ? null : title.InnerText, budget, "画布 " + (result.sheets.Count + 1)), root = XmlTopic(Child(sheet, "topic"), budget, 0) });
            }
            if (result.sheets.Count == 0) throw Invalid("旧版 XMind 没有可阅览的画布。");
            return result;
        }
    }
}

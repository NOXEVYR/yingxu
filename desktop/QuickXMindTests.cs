using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;

namespace YingXu.Desktop
{
    internal static class QuickXMindTests
    {
        private static int count;
        private static void Check(bool value, string name) { if(!value)throw new Exception("FAILED: "+name);Console.WriteLine("PASS "+name);count++; }
        private static void Archive(string file, params string[] values)
        {
            using(var output=new FileStream(file,FileMode.Create,FileAccess.Write,FileShare.None))
            using(var zip=new ZipArchive(output,ZipArchiveMode.Create))
                for(int i=0;i<values.Length;i+=2)using(var stream=zip.CreateEntry(values[i],CompressionLevel.Optimal).Open())using(var writer=new StreamWriter(stream,new UTF8Encoding(false)))writer.Write(values[i+1]);
        }
        private static void Reject(string file,string name)
        {
            byte[] before=File.ReadAllBytes(file);bool failed=false;
            try { QuickXMindDocument.Read(file); } catch(InvalidDataException){failed=true;} catch(ArgumentException){failed=true;} catch(IOException){failed=true;}
            Check(failed,name);Check(before.SequenceEqual(File.ReadAllBytes(file)),name+" leaves archive bytes unchanged");
        }
        [STAThread]
        private static int Main(string[] args)
        {
            string parent=Path.GetFullPath(args[0]);
            string temporary=Path.Combine(parent,"yingxu-xmind-parser-"+Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(temporary);
            try
            {
                string file=Path.Combine(temporary,"合成只读.xmind");
                string json="[{\"title\":\"第一画布\",\"theme\":{\"centralTopic\":{\"properties\":{\"svg:fill\":\"#111111\",\"fo:color\":\"#222222\"}}},\"rootTopic\":{\"id\":\"same\",\"title\":\"中文根主题\",\"children\":{\"attached\":[{\"id\":\"same\",\"title\":\"浅色主题\",\"style\":{\"properties\":{\"svg:fill\":\"#ffffff\",\"fo:color\":\"#eeeeee\"}}}],\"detached\":[{\"title\":\"浮动主题\"}]}}},{\"title\":\"第二画布\",\"rootTopic\":{\"title\":\"跨画布查找目标\"}}]";
                Archive(file,"content.json",json,"attachments/unchanged.txt","untouched");
                byte[] before=File.ReadAllBytes(file);File.SetAttributes(file,File.GetAttributes(file)|FileAttributes.ReadOnly);
                try
                {
                    var model=QuickXMindDocument.Read(file);
                    Check(model.kind=="xmind" && model.format=="json" && model.sheets.Count==2,"modern XMind contains two normalized sheets");
                    Check(model.sheets[0].root.title=="中文根主题" && model.sheets[0].root.children.Count==2,"Chinese attached and detached topics preserved");
                    Check(model.sheets[0].root.id!=model.sheets[0].root.children[0].id,"duplicate source IDs receive distinct projection identities");
                    Check(model.sheets[0].root.fill=="#111111" && model.sheets[0].root.color=="#222222","source theme colors retained for display-layer contrast correction");
                    Check(model.sheets[0].root.children[0].color=="#eeeeee","explicit topic style retained in read-only projection");
                    Check(model.notice.Contains("未完整呈现"),"quick view declares unsupported presentation features");
                    Check(before.SequenceEqual(File.ReadAllBytes(file)),"read-only attribute archive including attachments remains byte identical");
                }
                finally { File.SetAttributes(file,File.GetAttributes(file)&~FileAttributes.ReadOnly); }
                Archive(file,"content.xml","<?xml version=\"1.0\"?><xmap-content xmlns=\"urn:xmind:xmap:xmlns:content:2.0\"><sheet><title>旧画布</title><topic><title>旧版根</title><children><topics type=\"attached\"><topic><title>子节点</title></topic></topics></children></topic></sheet></xmap-content>");
                var xml=QuickXMindDocument.Read(file);
                Check(xml.format=="xml" && xml.sheets[0].root.children[0].title=="子节点" && xml.notice.Contains("仅预览主题结构"),"legacy XML safely displays labeled structure-only projection");
                Archive(file,"content.xml","<!DOCTYPE xmap-content [<!ENTITY text SYSTEM \"file:///never-read-private-data\">]><xmap-content><sheet><topic><title>&text;</title></topic></sheet></xmap-content>");
                Reject(file,"XML external entities and DTD prohibited");
                Archive(file,"content.json",json,"../outside.txt","unsafe");Reject(file,"path traversal rejected without extraction");
                Archive(file,"content.json",json,"content.json",json);Reject(file,"duplicate archive member rejected");
                Archive(file,"content.json",json,"CONTENT.JSON",json);Reject(file,"case-ambiguous content member rejected");
                Archive(file,"content.json","[]");Reject(file,"empty sheet list rejected");
                Archive(file,"content.json","[{\"rootTopic\":{\"title\":17}}]");Reject(file,"non-text title rejected");
                Archive(file,"content.json","[{\"rootTopic\":{\"title\":\""+new string('a',4097)+"\"}}]");Reject(file,"oversized title rejected");
                Archive(file,"content.json","not json");Reject(file,"malformed JSON rejected");
                Archive(file,"content.json","[{\"unknown\":["+String.Join(",",Enumerable.Repeat("{}",50001))+"],\"rootTopic\":{\"title\":\"root\"}}]");Reject(file,"many short containers rejected before JSON object allocation");
                Archive(file,"content.json","[{\"unknown\":["+String.Join(",",Enumerable.Repeat("0",100001))+"],\"rootTopic\":{\"title\":\"root\"}}]");Reject(file,"large primitive arrays rejected before JSON object allocation");
                Archive(file,"content.json","[{\"rootTopic\":{\"title\":\"literal { [ , \\\"quoted\\\" ] }\"}}]");
                Check(QuickXMindDocument.Read(file).sheets[0].root.title=="literal { [ , \"quoted\" ] }","JSON budget ignores structural punctuation inside escaped titles");
                Archive(file,"attachment.txt","no content");Reject(file,"missing topic content rejected");
                File.WriteAllBytes(file,new byte[]{80,75,3,4});Reject(file,"truncated ZIP rejected");
                Archive(file,"content.json",json);
                byte[] damaged=File.ReadAllBytes(file);
                for(int i=0;i<damaged.Length-4;i++)if(damaged[i]==80&&damaged[i+1]==75&&damaged[i+2]==1&&damaged[i+3]==2){damaged[i+16]^=1;break;}
                File.WriteAllBytes(file,damaged);Reject(file,"content CRC mismatch rejected");
                string deep="{\"title\":\"leaf\"}";
                for(int i=0;i<66;i++)deep="{\"title\":\"branch\",\"children\":{\"attached\":["+deep+"]}}";
                Archive(file,"content.json","[{\"rootTopic\":"+deep+"}]");Reject(file,"excessively deep JSON hierarchy rejected");
                Archive(file,"content.json",json,"large.txt",new string('z',2*1024*1024));Reject(file,"extreme decompression ratio rejected before entry inflation");
                Check(!File.Exists(Path.Combine(parent,"outside.txt")) && !Directory.Exists(Path.Combine(parent,"outside.txt")),"parser never creates extracted paths");
                Console.WriteLine("Quick XMind parser: "+count+" checks passed.");return 0;
            }
            catch(Exception error) { Console.Error.WriteLine(error);return 1; }
            finally
            {
                // The sole cleanup target is the new, ordinary directory created above.
                if(Path.GetDirectoryName(temporary)==parent && Path.GetFileName(temporary).StartsWith("yingxu-xmind-parser-",StringComparison.Ordinal) && Directory.Exists(temporary) && (File.GetAttributes(temporary)&FileAttributes.ReparsePoint)==0)Directory.Delete(temporary,true);
            }
        }
    }
}

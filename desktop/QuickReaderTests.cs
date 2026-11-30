using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace YingXu.Desktop
{
    internal static class QuickReaderTests
    {
        private static int count;
        private static void Check(bool value,string name)
        {
            if(!value)throw new Exception("FAILED: "+name);
            Console.WriteLine("PASS "+name);count++;
        }
        private static object Field(object value,string name)
        {
            return value.GetType().GetField(name,BindingFlags.NonPublic|BindingFlags.Instance).GetValue(value);
        }
        private static async Task AwaitReaderTask(Task work)
        {
            if(await Task.WhenAny(work,Task.Delay(25000))!=work)
                throw new TimeoutException("Reader integration timed out");
            await work;
        }
        private static async Task<string> ReaderScript(WebView2 web,string code)
        {
            var task=web.CoreWebView2.ExecuteScriptAsync(code);
            await AwaitReaderTask(task);
            return await task;
        }
        private delegate bool EnumerateChild(IntPtr window,IntPtr parameter);
        [DllImport("user32.dll")]
        private static extern bool EnumChildWindows(IntPtr parent,EnumerateChild callback,IntPtr parameter);
        [DllImport("user32.dll",CharSet=CharSet.Unicode)]
        private static extern int GetClassName(IntPtr window,StringBuilder name,int maximum);
        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
        [DllImport("user32.dll")]
        private static extern bool IsChild(IntPtr parent,IntPtr window);
        [DllImport("user32.dll",SetLastError=true)]
        private static extern IntPtr SendMessageTimeout(IntPtr window,uint message,UIntPtr wParam,IntPtr lParam,uint flags,uint timeout,out UIntPtr result);
        [StructLayout(LayoutKind.Sequential)]
        private struct NativeRect { internal int left,top,right,bottom; }
        [StructLayout(LayoutKind.Sequential)]
        private struct GuiThreadInfo
        {
            internal uint size,flags;
            internal IntPtr active,focus,capture,menuOwner,moveSize,caret;
            internal NativeRect caretRect;
        }
        [DllImport("kernel32.dll")]
        private static extern uint GetCurrentThreadId();
        [DllImport("user32.dll",SetLastError=true)]
        private static extern bool GetGUIThreadInfo(uint thread,ref GuiThreadInfo info);
        private static GuiThreadInfo CurrentUiInput()
        {
            var info=new GuiThreadInfo { size=(uint)Marshal.SizeOf(typeof(GuiThreadInfo)) };
            if(!GetGUIThreadInfo(GetCurrentThreadId(),ref info))
                throw new InvalidOperationException("Cannot read this fixture UI thread's input state: "+Marshal.GetLastWin32Error());
            return info;
        }
        private static bool NativeReaderHasFocus(WebView2 web,Form window,GuiThreadInfo info)
        {
            return (info.active==window.Handle || IsChild(window.Handle,info.active)) &&
                (info.focus==web.Handle || IsChild(web.Handle,info.focus));
        }
        private static async Task NativeZoomWheel(WebView2 web)
        {
            // CDP mouse events reach the renderer, not the host's Ctrl+wheel
            // accelerator. Send a bounded message ONLY to this fixture's child
            // HWND; never change global input state or dispatch system input.
            uint owner;
            GetWindowThreadProcessId(web.Handle,out owner);
            Check(owner==(uint)Process.GetCurrentProcess().Id,"zoom fixture owns its native WebView parent");
            Form window=web.FindForm();
            Check(window!=null && !window.IsDisposed && window.Visible && web.Visible && web.Enabled,
                "zoom fixture has a visible enabled native input surface");
            Check(web.CoreWebView2.Settings.IsZoomControlEnabled && web.CoreWebView2.Settings.AreBrowserAcceleratorKeysEnabled,
                "zoom fixture retains browser zoom and accelerator settings");
            GetWindowThreadProcessId(window.Handle,out owner);
            Check(owner==(uint)Process.GetCurrentProcess().Id,"zoom activation targets only this fixture's form");
            var nativeInput=CurrentUiInput();
            Console.WriteLine("ZOOM_FOCUS before active="+(Form.ActiveForm==window)+" form="+window.ContainsFocus+
                " web="+web.ContainsFocus+" native_owned="+NativeReaderHasFocus(web,window,nativeInput)+
                " dom="+await ReaderScript(web,"document.hasFocus()"));
            // Menu PerformClick/Close does not model a click back into the page.
            // Match DesktopContext.Open's Show/Activate route, only for this owned
            // form. A native WebView child need not equal WinForms' ActiveForm.
            window.Activate();
            bool requested=web.Focus(); // Diagnostic only: the renderer owns a child HWND.
            var focusWait=Stopwatch.StartNew();
            while(focusWait.ElapsedMilliseconds<1500 && !NativeReaderHasFocus(web,window,CurrentUiInput())) {
                await Task.Yield();await Task.Delay(10);
            }
            nativeInput=CurrentUiInput();
            string domFocus=await ReaderScript(web,"document.hasFocus()");
            Console.WriteLine("ZOOM_FOCUS after requested="+requested+" active="+(Form.ActiveForm==window)+
                " form="+window.ContainsFocus+" web="+web.ContainsFocus+" native_owned="+NativeReaderHasFocus(web,window,nativeInput)+" dom="+domFocus+
                " context="+(SynchronizationContext.Current==null?"null":SynchronizationContext.Current.GetType().Name));
            Check(NativeReaderHasFocus(web,window,nativeInput) && window.ContainsFocus && web.ContainsFocus && domFocus=="true",
                "owned reader receives native and document focus before zoom input");
            uint browser=(uint)web.CoreWebView2.BrowserProcessId;
            var candidates=new List<IntPtr>();
            EnumChildWindows(web.Handle,delegate(IntPtr child,IntPtr ignored) {
                var name=new StringBuilder(128);GetClassName(child,name,name.Capacity);
                uint process;GetWindowThreadProcessId(child,out process);
                if(name.ToString()=="Chrome_RenderWidgetHostHWND" && process==browser)candidates.Add(child);
                return true;
            },IntPtr.Zero);
            Check(candidates.Count==1,"zoom input resolves exactly one owned browser widget");
            IntPtr target=candidates[0];
            GetWindowThreadProcessId(target,out owner);
            Check(IsChild(web.Handle,target) && owner==browser,"zoom target is still the fixture browser child");
            Point point=web.PointToScreen(new Point(web.ClientSize.Width/2,web.ClientSize.Height/2));
            Check(point.X>=Int16.MinValue && point.X<=Int16.MaxValue && point.Y>=Int16.MinValue && point.Y<=Int16.MaxValue,
                "native zoom coordinates fit the wheel message");
            int coordinates=unchecked((ushort)point.X|((int)(ushort)point.Y<<16));
            UIntPtr result;
            // WM_MOUSEWHEEL; MK_CONTROL + one positive WHEEL_DELTA.
            IntPtr delivered=SendMessageTimeout(target,0x020A,new UIntPtr((uint)((120<<16)|0x0008)),
                new IntPtr(coordinates),0x0002,1000,out result);
            Check(delivered!=IntPtr.Zero,"owned native zoom wheel completes within one second");
        }
        private static void WriteXMindFixture(string path,string member,string content)
        {
            using(var output=File.Create(path))
            using(var archive=new System.IO.Compression.ZipArchive(output,System.IO.Compression.ZipArchiveMode.Create))
            using(var entry=archive.CreateEntry(member).Open())
            using(var writer=new StreamWriter(entry,new UTF8Encoding(false)))writer.Write(content);
        }
        private static async Task CloseReaderFixture(QuickReaderWindow window,WebView2 web)
        {
            TaskCompletionSource<bool> exited=null;
            if(web.CoreWebView2!=null) {
                exited=new TaskCompletionSource<bool>();
                web.CoreWebView2.Environment.BrowserProcessExited+=(sender,args)=>exited.TrySetResult(true);
            }
            window.Close();await Task.Yield();
            if(exited!=null)await AwaitReaderTask(exited.Task);
        }
        private static async Task NativeXMindWindowTests(string temporary)
        {
            string file=Path.Combine(temporary,"合成 明暗节点.xmind");
            string modern="[{\"id\":\"sheet-a\",\"title\":\"明暗节点\",\"rootTopic\":{\"id\":\"root-a\",\"title\":\"合成 XMind 可读性\",\"style\":{\"properties\":{\"svg:fill\":\"#101010\",\"fo:color\":\"#202020\"}},\"children\":{\"attached\":[{\"id\":\"light-node\",\"title\":\"浅色节点\",\"style\":{\"properties\":{\"svg:fill\":\"#ffffff\",\"fo:color\":\"#eeeeee\"}}},{\"id\":\"dark-node\",\"title\":\"深色节点\",\"style\":{\"properties\":{\"svg:fill\":\"#191919\",\"fo:color\":\"#151515\"}}}]}}},{\"id\":\"sheet-b\",\"title\":\"第二画布\",\"rootTopic\":{\"id\":\"second-root\",\"title\":\"第二画布正文\"}}]";
            WriteXMindFixture(file,"content.json",modern);
            byte[] before=File.ReadAllBytes(file);
            bool rejected=false;try { QuickReaderDocument.Read(file); } catch(InvalidDataException) { rejected=true; }
            Check(rejected,"XMind archive cannot enter the plain-text decoder");
            File.SetAttributes(file,File.GetAttributes(file)|FileAttributes.ReadOnly);
            try {
                for(int attempt=0;attempt<2;attempt++) {
                    string[] handed=null;
                    using(var window=new QuickReaderWindow(file,paths=>handed=paths,initialize:false)) {
                        window.Show();await Task.Yield();
                        await AwaitReaderTask(window.InitializeAsync());
                        var web=(WebView2)Field(window,"web");
                        Check(web.CoreWebView2!=null,"XMind initializes a native reader browser on open "+attempt);
                        DateTime until=DateTime.UtcNow.AddSeconds(15);
                        while(DateTime.UtcNow<until) {
                            await Task.Yield();await Task.Delay(20);
                            if(await ReaderScript(web,"!!window.YingXuQuickXmind&&window.YingXuQuickXmind.summary().ready")=="true")break;
                        }
                        Check(await ReaderScript(web,"!!window.YingXuQuickXmind&&window.YingXuQuickXmind.summary().ready")=="true","native XMind viewer reaches ready on open "+attempt);
                        Check(await ReaderScript(web,"window.YingXuQuickXmind.summary().sheetCount===2&&document.querySelectorAll('button.topic').length===3")=="true","native XMind renders the first sheet as real topic nodes");
                        Check(!window.Controls.OfType<ToolStrip>().Any() && ((Button)Field(window,"zoom")).Parent==window.StudioButton.Parent,"XMind shares the compact caption without a second native toolbar");
                        if(attempt==0) {
                            string contrast="(()=>{const lum=s=>{const a=s.match(/[\\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]};return [...document.querySelectorAll('button.topic')].every(n=>{const s=getComputedStyle(n),a=lum(s.color),b=lum(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5})})()";
                            Check(await ReaderScript(web,contrast)=="true","actual dark and light XMind node styles meet 4.5 contrast");
                            Check(await ReaderScript(web,"!document.querySelector('[contenteditable=\"true\"],textarea')")=="true","XMind quick page exposes no editable source controls");
                            await ReaderScript(web,"document.querySelector('#sheets').value='1';document.querySelector('#sheets').dispatchEvent(new Event('change'))");
                            Check(await ReaderScript(web,"window.YingXuQuickXmind.summary().activeSheet===1&&document.querySelector('button.topic').textContent==='第二画布正文'")=="true","native XMind changes sheets without modifying the archive");
                            await ReaderScript(web,"document.querySelector('#query').value='浅色节点';document.querySelector('#query').dispatchEvent(new Event('input'))");
                            Check(await ReaderScript(web,"window.YingXuQuickXmind.summary().activeSheet===0&&window.YingXuQuickXmind.summary().matchCount===1&&document.querySelector('.topic.selected').textContent==='浅色节点'")=="true","XMind search finds and reveals a topic on another sheet");
                            Check(await ReaderScript(web,"!document.querySelector('#copy').disabled")=="true","selected XMind topic retains the explicit copy action without touching the clipboard");
                            ((ToolStripMenuItem)Field(window,"larger")).PerformClick();await Task.Yield();
                            Check(Math.Abs(web.ZoomFactor-1.1)<.01&&((Button)Field(window,"zoom")).Text=="110%","XMind title percentage controls its real WebView scale");
                            window.StudioButton.PerformClick();
                            Check(handed!=null&&handed.Length==1&&handed[0]==file,"XMind handoff keeps the canonical original file path");
                        }
                        Check(!File.Exists(Path.Combine(Hub.Data,"server.pid.json"))&&!Directory.Exists(Path.Combine(temporary,"projects")),"XMind quick open does not start or populate the project backend");
                        await CloseReaderFixture(window,web);
                        Check(window.IsDisposed,"XMind reader closes completely on open "+attempt);
                        Check(before.SequenceEqual(File.ReadAllBytes(file)),"read-only XMind bytes survive open and close "+attempt);
                    }
                }
            } finally { File.SetAttributes(file,FileAttributes.Normal); }
            string legacy=Path.Combine(temporary,"合成 旧版结构.xmind");
            WriteXMindFixture(legacy,"content.xml","<?xml version=\"1.0\" encoding=\"UTF-8\"?><xmap-content xmlns=\"urn:xmind:xmap:xmlns:content:2.0\"><sheet id=\"legacy-sheet\"><title>旧版画布</title><topic id=\"legacy-root\"><title>旧版结构主题</title></topic></sheet></xmap-content>");
            byte[] legacyBefore=File.ReadAllBytes(legacy);
            using(var window=new QuickReaderWindow(legacy,paths=>{},initialize:false)) {
                Console.WriteLine("XMIND_LEGACY_BEFORE context="+(SynchronizationContext.Current==null?"null":SynchronizationContext.Current.GetType().FullName));
                window.Show();await Task.Yield();
                await AwaitReaderTask(window.InitializeAsync());
                var web=(WebView2)Field(window,"web");
                Console.WriteLine("XMIND_LEGACY_AFTER initialized="+(web.CoreWebView2!=null)+" status="+((Label)Field(window,"loading")).Text);
                if(web.CoreWebView2==null && File.Exists(Path.Combine(Hub.Data,"desktop.log")))Console.WriteLine(File.ReadAllText(Path.Combine(Hub.Data,"desktop.log")));
                Check(web.CoreWebView2!=null,"legacy XML initializes its real native browser");
                DateTime until=DateTime.UtcNow.AddSeconds(15);
                while(DateTime.UtcNow<until) { await Task.Yield();await Task.Delay(20);if(await ReaderScript(web,"!!window.YingXuQuickXmind&&window.YingXuQuickXmind.summary().ready")=="true")break; }
                Check(await ReaderScript(web,"document.querySelector('#notice').textContent.includes('旧版 XML')&&document.querySelector('button.topic').textContent==='旧版结构主题'")=="true","native legacy XML reader labels its structure-only rendering");
                await CloseReaderFixture(window,web);
            }
            Check(legacyBefore.SequenceEqual(File.ReadAllBytes(legacy)),"legacy XML quick preview preserves original ZIP bytes");
            string broken=Path.Combine(temporary,"合成 损坏包.xmind");File.WriteAllBytes(broken,new byte[]{80,75,3,4,1,2,3});
            byte[] brokenBefore=File.ReadAllBytes(broken);
            using(var window=new QuickReaderWindow(broken,paths=>{},initialize:false)) {
                window.Show();await Task.Yield();
                await AwaitReaderTask(window.InitializeAsync());
                var loading=(Label)Field(window,"loading");
                var web=(WebView2)Field(window,"web");
                Check(!window.IsDisposed&&loading.Visible&&loading.Text.StartsWith("无法快速阅览"),"damaged XMind reports a readable error while keeping its window alive");
                Check(!web.Visible,"damaged XMind removes the native WebView surface instead of hiding the error beneath it");
                Check(loading.Width>0&&loading.Height>0&&window.GetChildAtPoint(new Point(loading.Left+loading.Width/2,loading.Top+loading.Height/2))==loading,"damaged XMind error label owns the visible content hit area");
                Check(!((Button)Field(window,"zoom")).Enabled&&window.StudioButton.Enabled,"failed reader disables empty-page zoom but preserves the main-workspace handoff");
                Check((bool)Field(window,"pageFailed"),"reader error is terminal so a late navigation callback cannot hide it");
                await CloseReaderFixture(window,web);
            }
            Check(brokenBefore.SequenceEqual(File.ReadAllBytes(broken)),"damaged XMind bytes remain unchanged");
        }
        private static void RejectOpenedPath(string path,string name)
        {
            bool rejected=false;
            try { Hub.ResolveOpenedFilePath(path); }
            catch(ArgumentException) { rejected=true; }
            catch(InvalidDataException) { rejected=true; }
            catch(IOException) { rejected=true; }
            catch(UnauthorizedAccessException) { rejected=true; }
            Check(rejected,name);
        }
        private static async Task JunctionPaths(string temporary)
        {
            string fixture=Path.Combine(temporary,"junction-fixture");Directory.CreateDirectory(fixture);
            string target=Path.Combine(fixture,"真实 文稿");Directory.CreateDirectory(target);
            string alias=Path.Combine(fixture,"别名 资料");
            string original="# 联接中文标题\r\n\r\n保留 **正文** 与 BOM。\r\n";
            string file=Path.Combine(target,"中文 笔记.md"),opened=Path.Combine(alias,"中文 笔记.md");
            File.WriteAllText(file,original,new UTF8Encoding(true));byte[] before=File.ReadAllBytes(file);
            string command="$ErrorActionPreference='Stop'; New-Item -ItemType Junction -Path '"+alias.Replace("'","''")+"' -Target '"+target.Replace("'","''")+"' | Out-Null";
            var start=new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"WindowsPowerShell","v1.0","powershell.exe"),
                "-NoProfile -NonInteractive -EncodedCommand "+Convert.ToBase64String(Encoding.Unicode.GetBytes(command))) {
                UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden,RedirectStandardOutput=true,RedirectStandardError=true };
            try
            {
                using(var process=Process.Start(start))
                {
                    if(!process.WaitForExit(15000))throw new TimeoutException("Junction fixture creation did not complete");
                    string errors=process.StandardError.ReadToEnd();
                    Check(process.ExitCode==0,"temporary directory junction created without elevation: "+errors);
                }
                Check((File.GetAttributes(alias)&FileAttributes.ReparsePoint)!=0,"fixture is a real filesystem junction");
                string canonical=Hub.ResolveOpenedFilePath(file);
                Check(String.Equals(canonical,Path.GetFullPath(file),StringComparison.OrdinalIgnoreCase),"ordinary shell path remains canonical");
                Check(String.Equals(Hub.ResolveOpenedFilePath(opened),canonical,StringComparison.OrdinalIgnoreCase),"shell junction path resolves to real file");
                Check(LaunchOptions.Parse(new[]{"--open",opened},Hub.Root).Paths.Single()==canonical,"explicit shell open canonicalizes junction");
                Check(LaunchOptions.Parse(new[]{opened},Hub.Root).Paths.Single()==canonical,"positional shell open canonicalizes junction");
                Check(OpenInbox.Decode(OpenInbox.Encode(new[]{opened})).Single()==canonical,"IPC decode canonicalizes junction path");
                Check(QuickReaderDocument.Read(opened)==original,"junction reader retains exact Chinese text");
                bool rejected=false;try { Hub.ValidateNativeFilePath(opened); } catch(InvalidDataException) { rejected=true; }
            catch(IOException) { rejected=true; }
                Check(rejected,"registered native path validator still rejects junctions");
                string[] handed=null;
                using(var window=new QuickReaderWindow(opened,paths=>handed=paths,initialize:false))
                {
                    window.Show(); await Task.Yield();
                    var button=window.StudioButton;
                    button.PerformClick();
                    Check(handed!=null&&handed.Length==1&&handed[0]==canonical,"junction reader workspace handoff uses canonical file");
                }
                string executable=Path.Combine(target,"blocked.exe");File.WriteAllBytes(executable,new byte[]{77,90});
                string directory=Path.Combine(target,"folder.md");Directory.CreateDirectory(directory);
                RejectOpenedPath("relative.md","relative shell file rejected");
                RejectOpenedPath(@"\\localhost\share\note.md","UNC shell file rejected before access");
                RejectOpenedPath(file+":other.md","ADS shell file rejected");
                RejectOpenedPath(@"\\?\"+file,"extended device shell path rejected");
                RejectOpenedPath(@"\\.\NUL","device shell path rejected");
                RejectOpenedPath(Path.Combine(alias,"blocked.exe"),"executable shell file rejected");
                RejectOpenedPath(Path.Combine(alias,"folder.md"),"directory disguised as Markdown rejected");
                RejectOpenedPath(Path.Combine(alias,"missing.md"),"missing shell file rejected");
                Check(before.SequenceEqual(File.ReadAllBytes(file)),"junction routing and handoff preserve original bytes and BOM");
            }
            finally
            {
                // Never recursively delete a junction: unlink this fixture alias
                // only, before the build runner removes the ordinary temp root.
                if(Directory.Exists(alias))Directory.Delete(alias);
            }
            Check(File.Exists(file)&&before.SequenceEqual(File.ReadAllBytes(file)),"junction cleanup leaves target and original bytes intact");
        }
        private static void RunOnUiMessageLoop(Func<Task> action)
        {
            Exception failure=null;
            // Keep one STA message loop alive for the entire suite, just like
            // the product. Closing a short-lived helper Form used to tear down
            // the UI synchronization context before later reader windows.
            using(var context=new ApplicationContext())
            using(var start=new System.Windows.Forms.Timer { Interval=1 })
            {
                start.Tick+=async delegate
                {
                    start.Stop();
                    try {
                        Check(Application.MessageLoop && Thread.CurrentThread.GetApartmentState()==ApartmentState.STA &&
                            SynchronizationContext.Current is WindowsFormsSynchronizationContext,
                            "reader suite runs in one STA Windows Forms message loop");
                        await action();
                    }
                    catch(Exception error) { failure=error; }
                    finally { context.ExitThread(); }
                };
                start.Start();
                Application.Run(context);
            }
            if(failure!=null)throw new InvalidOperationException("Native WebView fixtures failed: "+failure);
        }
        private static Task<string> ScriptAsync(CoreWebView2 web,string code) { return web.ExecuteScriptAsync(code); }
        private static async Task WaitForScriptAsync(CoreWebView2 web,string expression,string name,int seconds=20)
        {
            DateTime until=DateTime.UtcNow.AddSeconds(seconds);string last="";
            while(DateTime.UtcNow<until)
            {
                last=await ScriptAsync(web,expression);
                if(last=="true")return;
                await Task.Delay(20);
            }
            throw new TimeoutException("Timed out waiting for "+name+"; last WebView result="+last);
        }
        private static async Task WaitForConditionAsync(Func<bool> condition,string name,int seconds=20)
        {
            DateTime until=DateTime.UtcNow.AddSeconds(seconds);
            while(DateTime.UtcNow<until) { if(condition())return;await Task.Delay(20); }
            throw new TimeoutException("Timed out waiting for "+name);
        }
        private static bool CanOpenExclusively(string path)
        {
            try { using(var stream=new FileStream(path,FileMode.Open,FileAccess.ReadWrite,FileShare.None))return true; }
            catch(IOException) { return false; }
        }
        private static string QuoteArgument(string value) { return "\""+value.Replace("\\","\\\\").Replace("\"","\\\"")+"\""; }
        private static string CreateVideoFixture(string temporary,string runtimeRoot)
        {
            string ffmpeg=Path.Combine(runtimeRoot,"ffmpeg","bin","ffmpeg.exe");
            if(!File.Exists(ffmpeg))throw new FileNotFoundException("The locked test runtime must include FFmpeg.",ffmpeg);
            string file=Path.Combine(temporary,"synthetic-video.mp4");
            var start=new ProcessStartInfo(ffmpeg,"-hide_banner -loglevel error -y -filter_threads 1 -filter_complex_threads 1 -threads 1 -f lavfi -i \"testsrc2=size=160x90:rate=25\" -t 6 -an -c:v libx264 -threads 1 -preset ultrafast -crf 30 -pix_fmt yuv420p -movflags +faststart "+QuoteArgument(file))
                {UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden,RedirectStandardOutput=true,RedirectStandardError=true};
            using(var process=Process.Start(start))
            {
                if(!process.WaitForExit(30000)){try{process.Kill();}catch{}throw new TimeoutException("Synthetic video generation exceeded 30 seconds.");}
                string errors=process.StandardError.ReadToEnd();
                if(process.ExitCode!=0||!File.Exists(file)||new FileInfo(file).Length<1024)throw new InvalidOperationException("Locked FFmpeg could not generate the native video fixture: "+errors);
            }
            Check(File.Exists(file)&&new FileInfo(file).Length>1024,"locked FFmpeg generated isolated H.264 playback fixture");
            return file;
        }
        private static string Json(object value) { return new JavaScriptSerializer().Serialize(value); }
        private static async Task ClickTrusted(CoreWebView2 web,string selector)
        {
            var serializer=new JavaScriptSerializer();
            string raw=await web.ExecuteScriptAsync("JSON.stringify((()=>{const r=document.querySelector("+Json(selector)+").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})())");
            var point=serializer.Deserialize<Dictionary<string,object>>(serializer.Deserialize<string>(raw));
            double x=Convert.ToDouble(point["x"]),y=Convert.ToDouble(point["y"]);
            await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",serializer.Serialize(new{type="mousePressed",x=x,y=y,button="left",buttons=1,clickCount=1}));
            await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",serializer.Serialize(new{type="mouseReleased",x=x,y=y,button="left",buttons=0,clickCount=1}));
        }
        private static async Task<double[]> BoundsAsync(CoreWebView2 web,string selector)
        {
            var serializer=new JavaScriptSerializer();
            string raw=await web.ExecuteScriptAsync("JSON.stringify((()=>{const n=document.querySelector("+Json(selector)+");if(!n)throw Error('missing '+"+Json(selector)+");const r=n.getBoundingClientRect();return [r.left,r.top,r.width,r.height]})())");
            return serializer.Deserialize<double[]>(serializer.Deserialize<string>(raw));
        }
        private static async Task MouseAsync(CoreWebView2 web,string type,double x,double y,string button,int buttons)
        {
            await web.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",
                new JavaScriptSerializer().Serialize(new{type=type,x=x,y=y,button=button,buttons=buttons,clickCount=1}));
        }
        private static async Task KeyTrusted(CoreWebView2 web,string key,string code,int virtualKey)
        {
            var serializer=new JavaScriptSerializer();
            await web.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent",serializer.Serialize(new{type="keyDown",key=key,code=code,windowsVirtualKeyCode=virtualKey,nativeVirtualKeyCode=virtualKey}));
            await web.CallDevToolsProtocolMethodAsync("Input.dispatchKeyEvent",serializer.Serialize(new{type="keyUp",key=key,code=code,windowsVirtualKeyCode=virtualKey,nativeVirtualKeyCode=virtualKey}));
        }
        private static async Task NativeQuickVideoTests(string file,string browserRoot)
        {
            string previous=Environment.GetEnvironmentVariable("YINGXU_WEBVIEW2_MODE");
            Environment.SetEnvironmentVariable("YINGXU_WEBVIEW2_MODE","bundled");
            QuickReaderWindow window=null;
            try
            {
                VideoPlayback handed=null;string[] handedPaths=null;
                window=new QuickReaderWindow(file,paths=>handedPaths=paths,initialize:false,openVideoStudio:(paths,playback)=>{handedPaths=paths;handed=playback;});
                window.Show();await Task.Yield();
                var web=(WebView2)Field(window,"web");
                var environment=await CoreWebView2Environment.CreateAsync(browserRoot,Path.Combine(Hub.Cache,"native-quick-video-profile"),new CoreWebView2EnvironmentOptions { Language="zh-CN",AdditionalBrowserArguments="--autoplay-policy=no-user-gesture-required" });
                await web.EnsureCoreWebView2Async(environment);
                int mediaRequests=0,rangeRequests=0;
                web.CoreWebView2.WebResourceRequested+=(sender,e)=>{if(e.Request.Uri.EndsWith("/media",StringComparison.Ordinal)){mediaRequests++;if(e.Request.Headers.Contains("Range"))rangeRequests++;}};
                typeof(QuickReaderWindow).GetMethod("InitializeVideo",BindingFlags.Instance|BindingFlags.NonPublic).Invoke(window,new object[]{environment});
                await WaitForScriptAsync(web.CoreWebView2,"(()=>{const v=document.querySelector('video');return !!v&&v.readyState>=2&&!v.paused&&v.currentTime>.2})()","real WebView2 QuickReader playback",25);
                Check(await ScriptAsync(web.CoreWebView2,"document.querySelector('video').duration>5") == "true","native reader decodes synthetic video metadata");
                Check(mediaRequests>0,"native reader serves video through its bounded media route");
                await ScriptAsync(web.CoreWebView2,"document.querySelector('video').currentTime=2.2");
                await WaitForScriptAsync(web.CoreWebView2,"(()=>{const v=document.querySelector('video');return !v.seeking&&Math.abs(v.currentTime-2.2)<.2})()","native media seek across the local range route");
                Check(rangeRequests>0,"native WebView media seek requests byte ranges");

                // Exercise the controls as a desktop user does. A native CDP
                // pointer traverses the real WebView hit area; no DOM event is
                // dispatched from script to fake a hover or slider gesture.
                var screen=await BoundsAsync(web.CoreWebView2,".video-screen");
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('.video-screen').classList.contains('controls-hidden')","playing quick reader auto-hides its controls",10);
                await MouseAsync(web.CoreWebView2,"mouseMoved",screen[0]+screen[2]*.5,screen[1]+screen[3]*.22,"none",0);
                await MouseAsync(web.CoreWebView2,"mouseMoved",screen[0]+screen[2]*.5,screen[1]+screen[3]*.96,"none",0);
                await WaitForScriptAsync(web.CoreWebView2,"(()=>{const s=document.querySelector('.video-screen'),c=document.querySelector('.video-controls');return !s.classList.contains('controls-hidden')&&Number(getComputedStyle(c).opacity)>.95})()","moving the real pointer down reveals the quick-player seek controls",5);
                Check(await ScriptAsync(web.CoreWebView2,"(()=>{const s=document.querySelector('.video-screen').getBoundingClientRect(),c=document.querySelector('.video-seek').getBoundingClientRect();return c.width>100&&c.top>=s.top&&c.bottom<=s.bottom})()")=="true","revealed progress slider remains visible inside the quick-player viewport");

                // Drag the actual range input with mousePressed/mouseMoved/
                // mouseReleased and verify the media clock follows the drag.
                await ScriptAsync(web.CoreWebView2,"document.querySelector('video').currentTime=.2");
                await WaitForScriptAsync(web.CoreWebView2,"(()=>{const v=document.querySelector('video');return !v.seeking&&!v.paused&&Math.abs(v.currentTime-.2)<.08})()","reset the quick-player clock before the drag",5);
                var seek=await BoundsAsync(web.CoreWebView2,".video-seek");
                double seekY=seek[1]+seek[3]/2;
                await MouseAsync(web.CoreWebView2,"mouseMoved",seek[0]+seek[2]*.34,seekY,"none",0);
                await MouseAsync(web.CoreWebView2,"mousePressed",seek[0]+seek[2]*.34,seekY,"left",1);
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('video').paused","native seek drag temporarily pauses playback",2);
                await MouseAsync(web.CoreWebView2,"mouseMoved",seek[0]+seek[2]*.72,seekY,"left",1);
                await WaitForScriptAsync(web.CoreWebView2,"(()=>{const v=document.querySelector('video'),s=document.querySelector('.video-seek');return v.paused&&Math.abs(Number(s.value)-v.duration*.72)<.35})()","real pointer drag moves the quick-player seek thumb while playback is held",3);
                await MouseAsync(web.CoreWebView2,"mouseReleased",seek[0]+seek[2]*.72,seekY,"left",0);
                await WaitForScriptAsync(web.CoreWebView2,"(()=>{const v=document.querySelector('video');return !v.seeking&&!v.paused&&Math.abs(v.currentTime-v.duration*.72)<.35})()","real range drag scrubs to its thumb and resumes playback",3);
                Check(await ScriptAsync(web.CoreWebView2,"!document.querySelector('video').paused")=="true","quick-player drag scrub resumes its prior playing state");

                // Focus the player and send a trusted keyboard seek after the
                // controls have auto-hidden again. The paused state must keep
                // the controls available without another pointer gesture.
                await ScriptAsync(web.CoreWebView2,"document.querySelector('video').currentTime=.4;document.activeElement.blur()");
                await MouseAsync(web.CoreWebView2,"mouseMoved",screen[0]+screen[2]*.5,screen[1]+screen[3]*.22,"none",0);
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('.video-screen').classList.contains('controls-hidden')","playing controls hide before the focus test",10);
                await ScriptAsync(web.CoreWebView2,"document.querySelector('.video-screen').focus({preventScroll:true})");
                await WaitForScriptAsync(web.CoreWebView2,"!document.querySelector('.video-screen').classList.contains('controls-hidden')","keyboard focus reveals quick-player controls",5);
                await KeyTrusted(web.CoreWebView2,"ArrowLeft","ArrowLeft",37);
                await WaitForScriptAsync(web.CoreWebView2,"(()=>{const v=document.querySelector('video');return v.currentTime<.2})()","focused quick player responds to a trusted left-arrow seek",5);
                Check(await ScriptAsync(web.CoreWebView2,"document.activeElement===document.querySelector('.video-screen')&&!document.querySelector('video').paused")=="true","focused keyboard seek preserves the playing state");
                await ScriptAsync(web.CoreWebView2,"document.querySelector('video').currentTime=.5");
                await ClickTrusted(web.CoreWebView2,"[data-command=play]");
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('video').paused","quick-player pause button pauses playback",5);
                await Task.Delay(2400);
                Check(await ScriptAsync(web.CoreWebView2,"(()=>{const s=document.querySelector('.video-screen'),c=document.querySelector('.video-controls');return !s.classList.contains('controls-hidden')&&Number(getComputedStyle(c).opacity)>.95})()") == "true","paused quick-player controls stay visible after the hide interval");

                await ScriptAsync(web.CoreWebView2,"document.querySelector('video').currentTime=.5");
                await ClickTrusted(web.CoreWebView2,"[data-command=play]");
                await WaitForScriptAsync(web.CoreWebView2,"!document.querySelector('video').paused","quick-player resumes before the End-key boundary test",5);
                await ScriptAsync(web.CoreWebView2,"document.querySelector('.video-seek').focus({preventScroll:true})");
                await KeyTrusted(web.CoreWebView2,"End","End",35);
                await Task.Delay(250);
                Check(await ScriptAsync(web.CoreWebView2,"(()=>{const v=document.querySelector('video');return v.currentTime>=v.duration-.08&&v.paused})()") == "true","End on a playing quick video stops at the end without restarting from zero");

                await ClickTrusted(web.CoreWebView2,"[data-command=fullscreen]");
                await WaitForConditionAsync(()=>window.FormBorderStyle==FormBorderStyle.None&&!window.StudioButton.Parent.Visible,"real video fullscreen changes the native reader frame");
                Check(await ScriptAsync(web.CoreWebView2,"document.fullscreenElement===document.querySelector('.video-screen')")=="true","quick-player button enters actual WebView fullscreen");
                await ClickTrusted(web.CoreWebView2,"[data-command=fullscreen]");
                await WaitForConditionAsync(()=>window.FormBorderStyle==FormBorderStyle.Sizable&&window.StudioButton.Parent.Visible,"real video fullscreen restores native reader chrome");
                await ScriptAsync(web.CoreWebView2,"document.querySelector('video').currentTime=1.3");
                await ClickTrusted(web.CoreWebView2,"[data-command=play]");
                await WaitForScriptAsync(web.CoreWebView2,"(()=>{const v=document.querySelector('video');return !v.paused&&v.currentTime>1.4})()","resume at a mid-clip point before the workspace handoff");
                double before=Convert.ToDouble(await ScriptAsync(web.CoreWebView2,"document.querySelector('video').currentTime"));
                window.StudioButton.PerformClick();
                await WaitForConditionAsync(()=>handed!=null&&handedPaths!=null,"video workspace handoff");
                Check(handedPaths.Length==1&&String.Equals(handedPaths[0],Path.GetFullPath(file),StringComparison.OrdinalIgnoreCase),"video workspace handoff retains the canonical source path");
                Check(handed.playing&&Math.Abs(handed.time-before)<.08,"handoff pauses playback while preserving its exact current time and playing intent");
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('video').paused","reader pauses after video handoff");
                Check(!CanOpenExclusively(file),"open quick reader pins the video source against replacement");
                var exited=new TaskCompletionSource<bool>();environment.BrowserProcessExited+=(sender,e)=>exited.TrySetResult(true);
                window.Close();window=null;
                if(await Task.WhenAny(exited.Task,Task.Delay(15000))!=exited.Task)throw new TimeoutException("WebView browser process did not exit after the reader closed.");
                await exited.Task;
                Check(CanOpenExclusively(file),"closing quick reader releases its video source handle after WebView exit");
            }
            finally
            {
                if(window!=null)window.Close();
                Environment.SetEnvironmentVariable("YINGXU_WEBVIEW2_MODE",previous);
            }
        }
        private static async Task NativeReviewFrameUiTests(string file,string browserRoot,string temporary)
        {
            string frontend=Path.Combine(Hub.Root,"frontend");
            string playerSource=File.ReadAllText(Path.Combine(frontend,"video-player.js"),new UTF8Encoding(false,true));
            string reviewSource=File.ReadAllText(Path.Combine(frontend,"video-review.js"),new UTF8Encoding(false,true));
            string framesSource=File.ReadAllText(Path.Combine(frontend,"video-frames.js"),new UTF8Encoding(false,true));
            string video="data:video/mp4;base64,"+Convert.ToBase64String(File.ReadAllBytes(file));
            string png;
            using(var bitmap=new Bitmap(16,16))using(var graphics=Graphics.FromImage(bitmap))using(var memory=new MemoryStream())
            { graphics.Clear(Color.DarkOliveGreen);graphics.FillRectangle(Brushes.White,0,0,8,8);bitmap.Save(memory,System.Drawing.Imaging.ImageFormat.Png);png="data:image/png;base64,"+Convert.ToBase64String(memory.ToArray()); }
            var serializer=new JavaScriptSerializer();
            string setup="window.nativeFixture={calls:[],indexStarted:0,indexEnded:0,loops:0,lastTime:0,image:"+serializer.Serialize(png)+"};"+
                "window.nativeVideoReviewPlayer=YingXuVideo.mount(document.getElementById('player'),{name:'native fixture',src:"+serializer.Serialize(video)+",autoplay:true});"+
                "window.nativeVideoReviewPlayer.video.addEventListener('timeupdate',()=>{const t=window.nativeVideoReviewPlayer.video.currentTime;if(document.querySelector('[data-review=ab]')?.getAttribute('aria-pressed')==='true'&&t<window.nativeFixture.lastTime-.12)window.nativeFixture.loops++;window.nativeFixture.lastTime=t});"+
                "window.nativeApi=async(url,options={})=>{const method=options.method||'GET',body=options.body||{};window.nativeFixture.calls.push({url,method,body});"+
                "if(url==='/api/video/frames/capability')return {available:true,reason:'本机合成原生 WebView 验收'};"+
                "if(url==='/api/video/review/file/native-video')return {revision:'fixture-r1',review:{markers:[],in:null,out:null,a:null,b:null}};"+
                "if(url.startsWith('/api/video/exports?'))return {jobs:[]};"+
                "if(url==='/api/video/frames/index'&&method==='POST'){window.nativeFixture.indexStarted=window.nativeVideoReviewPlayer.video.currentTime;await new Promise(r=>setTimeout(r,750));window.nativeFixture.indexEnded=window.nativeVideoReviewPlayer.video.currentTime;return {id:'index-fixture'}};"+
                "if(url==='/api/video/frames/jobs/index-fixture')return {state:'ready',kind:'index',count:20,frames:20,verified_frames:20,elapsed:.75};"+
                "if(url==='/api/video/frames/index/index-fixture/frame'&&method==='POST')return {id:'frame-'+body.ordinal};"+
                "if(url.startsWith('/api/video/frames/jobs/frame-')){const ordinal=Number(url.slice(url.lastIndexOf('-')+1));return {state:'done',count:1,ordinal,pts:String(ordinal),time_base:'1/25',source_sha256:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',decode_mode:'verified-prefix',resume_seconds_approximate:.8+ordinal*.04,image_url:window.nativeFixture.image}};"+
                "if(url.includes('/api/video/frames/index/index-fixture/cancel')||url.includes('/api/video/frames/jobs/frame-'))return {cancelled:true};"+
                "return {error:'unexpected_fixture_api'};};"+
                "window.nativeReviewTab={id:'native-video',source:'file',videoReviewOpen:true};window.nativeReview=YingXuVideoReview.mount(window.nativeVideoReviewPlayer,{tab:window.nativeReviewTab,api:window.nativeApi,container:document.querySelector('#fixture'),onDirty:()=>{}});";
            string html="<!doctype html><html><head><meta charset='utf-8'><style>html,body,#fixture,#player{height:100%;margin:0}.video-screen{height:75vh}.video-frame-inspector,.video-review-content{font:14px sans-serif}.frame-actions{display:flex;gap:4px}</style></head><body><main id='fixture'><div id='player'></div></main><script>"+playerSource+"</script><script>"+reviewSource+"</script><script>"+framesSource+"</script><script>"+setup+"</script></body></html>";
            using(var host=new Form {Text="YingXu native video review fixture",StartPosition=FormStartPosition.CenterScreen,ClientSize=new Size(900,680),ShowInTaskbar=false})
            using(var web=new WebView2 {Dock=DockStyle.Fill,DefaultBackgroundColor=Color.Black})
            {
                host.Controls.Add(web);host.Show();await Task.Yield();
                var environment=await CoreWebView2Environment.CreateAsync(browserRoot,Path.Combine(Hub.Cache,"native-frame-review-profile"),new CoreWebView2EnvironmentOptions { Language="zh-CN",AdditionalBrowserArguments="--autoplay-policy=no-user-gesture-required" });
                await web.EnsureCoreWebView2Async(environment);
                var navigation=new TaskCompletionSource<bool>();web.CoreWebView2.NavigationCompleted+=(sender,e)=>navigation.TrySetResult(e.IsSuccess);web.NavigateToString(html);
                if(await Task.WhenAny(navigation.Task,Task.Delay(15000))!=navigation.Task)throw new TimeoutException("Native review fixture navigation timed out.");
                if(!await navigation.Task)throw new InvalidOperationException("Native review fixture navigation failed.");
                await WaitForScriptAsync(web.CoreWebView2,"(()=>{const v=document.querySelector('video');return !!v&&v.readyState>=2&&!v.paused&&v.currentTime>.2})()","native review fixture media playback",25);
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('.review-status').textContent.includes('审片记录已载入')","real WebView loads the review controls");
                await ScriptAsync(web.CoreWebView2,"document.querySelector('[data-review-tab=markers]').click()");
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('[data-review-tab=markers]').getAttribute('aria-selected')==='true'","review fixture opens the visible marker and A/B tools");
                await ScriptAsync(web.CoreWebView2,"window.nativeVideoReviewPlayer.seek(.45)");
                await WaitForScriptAsync(web.CoreWebView2,"Math.abs(window.nativeVideoReviewPlayer.video.currentTime-.45)<.08","review fixture A point seek");
                await ScriptAsync(web.CoreWebView2,"document.querySelector('[data-review=a]').click()");
                await ScriptAsync(web.CoreWebView2,"window.nativeVideoReviewPlayer.seek(1.1)");
                await WaitForScriptAsync(web.CoreWebView2,"Math.abs(window.nativeVideoReviewPlayer.video.currentTime-1.1)<.1","review fixture B point seek");
                await ScriptAsync(web.CoreWebView2,"document.querySelector('[data-review=b]').click();document.querySelector('[data-review=ab]').click()");
                await WaitForScriptAsync(web.CoreWebView2,"window.nativeFixture.loops>0","real video element follows the configured A/B loop");
                string abRaw=await ScriptAsync(web.CoreWebView2,"JSON.stringify({pressed:document.querySelector('[data-review=ab]').getAttribute('aria-pressed'),range:window.nativeReviewTab.videoReviewDraft&&[window.nativeReviewTab.videoReviewDraft.a,window.nativeReviewTab.videoReviewDraft.b],status:document.querySelector('.review-status').textContent})");
                var abState=serializer.Deserialize<Dictionary<string,object>>(serializer.Deserialize<string>(abRaw));
                Check((string)abState["pressed"]=="true","native review UI exposes the active A/B loop state");
                await ScriptAsync(web.CoreWebView2,"document.querySelector('[data-review=ab]').click()");
                double before=Convert.ToDouble(await ScriptAsync(web.CoreWebView2,"window.nativeVideoReviewPlayer.video.currentTime"));
                await ScriptAsync(web.CoreWebView2,"document.querySelector('[data-frame=start]').click()");
                await WaitForScriptAsync(web.CoreWebView2,"window.nativeFixture.indexEnded>window.nativeFixture.indexStarted+.2","frame indexing request leaves native video playback running",10);
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('.frame-status').textContent.includes('索引已就绪')","strict frame index becomes ready",10);
                double after=Convert.ToDouble(await ScriptAsync(web.CoreWebView2,"window.nativeVideoReviewPlayer.video.currentTime"));
                Check(await ScriptAsync(web.CoreWebView2,"!window.nativeVideoReviewPlayer.video.paused") == "true"&&after>before+.2,"background index readiness does not pause or reset playback");
                await ScriptAsync(web.CoreWebView2,"document.querySelector('[data-frame=enter]').click()");
                await WaitForScriptAsync(web.CoreWebView2,"!document.querySelector('.frame-overlay').hidden","explicit frame inspection displays the decoded still",10);
                Check(await ScriptAsync(web.CoreWebView2,"window.nativeVideoReviewPlayer.video.paused") == "true","entering strict frame inspection pauses the native video");
                await ScriptAsync(web.CoreWebView2,"document.querySelector('[data-frame=next]').click()");
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('.frame-overlay-label').textContent.includes('解码静帧 1 /')","strict next-frame button advances by displayed ordinal",10);
                Check(await ScriptAsync(web.CoreWebView2,"window.nativeVideoReviewPlayer.video.paused") == "true","strict adjacent frame remains a still while inspection is active");
                await ScriptAsync(web.CoreWebView2,"document.querySelector('[data-frame=resume]').click()");
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('.frame-overlay').hidden&&!window.nativeVideoReviewPlayer.video.paused","return-to-video resumes at the approximate seek",10);
                await ScriptAsync(web.CoreWebView2,"document.querySelector('[data-frame=cancel]').click()");
                await WaitForScriptAsync(web.CoreWebView2,"document.querySelector('.frame-status').textContent.includes('已关闭')","strict frame session cancellation reaches the test API",10);
                Check(await ScriptAsync(web.CoreWebView2,"window.nativeFixture.calls.some(x=>x.url==='/api/video/frames/index/index-fixture/cancel'&&x.method==='POST')") == "true","closing strict inspection cancels its synthetic index session");
                Console.WriteLine("NATIVE_FRAME_UI_TIMES="+await ScriptAsync(web.CoreWebView2,"JSON.stringify({indexed:window.nativeFixture.indexEnded-window.nativeFixture.indexStarted,playhead:window.nativeVideoReviewPlayer.video.currentTime})"));
                await web.CoreWebView2.ExecuteScriptAsync("window.nativeReview.destroy();window.nativeVideoReviewPlayer.destroy()");
                host.Close();await Task.Yield();
            }
        }
        [STAThread]
        private static int Main(string[] args)
        {
            string temporary=Path.GetFullPath(Path.Combine(Path.GetTempPath(),"yingxu-lifecycle-reader-"+Guid.NewGuid().ToString("N")));
            Directory.CreateDirectory(temporary);
            Hub.Root=args[0];Hub.Data=Path.Combine(temporary,"data");Hub.Cache=Path.Combine(temporary,"cache");
            Directory.CreateDirectory(Hub.Data);Directory.CreateDirectory(Hub.Cache);
            Environment.SetEnvironmentVariable("YINGXU_DATA_DIR",Hub.Data);
            Environment.SetEnvironmentVariable("YINGXU_PROJECTS_DIR",Path.Combine(temporary,"projects"));
            Hub.Url="http://127.0.0.1:1/";Hub.Port=1;
            Program.InstanceKey=Guid.NewGuid().ToString("N");Program.InitialFiles=new string[0];
            Program.ActivateEvent=new EventWaitHandle(false,EventResetMode.AutoReset);
            try
            {
                Application.EnableVisualStyles();
                typeof(Program).GetMethod("PrepareLibraries",BindingFlags.NonPublic|BindingFlags.Static).Invoke(null,null);
                bool readerZoomOnly=args.Contains("--reader-zoom-only");
                bool xmindOnly=args.Contains("--xmind-only");
                if(readerZoomOnly && xmindOnly)throw new ArgumentException("Choose one focused reader group");
                Console.WriteLine("READER_TEST_SCOPE="+(xmindOnly?"xmind-native-windows":readerZoomOnly?"text-reader-window-and-zoom":"all"));
                RunOnUiMessageLoop(async delegate {
                    if(xmindOnly) {
                        CoreWebView2Environment.SetLoaderDllFolderPath(Program.LoaderFolder);
                        await NativeXMindWindowTests(temporary);
                    } else await Run(temporary,readerZoomOnly);
                });
                Console.WriteLine("Quick reader tests passed: "+count);
                return 0;
            }
            catch (Exception error) { Console.WriteLine("READER_ERROR "+error); return 1; }
            finally
            {
                Program.ActivateEvent.Dispose();
                // Build runner removes only this isolated fixture after WebView exits.
                Console.WriteLine("ZOOM_FIXTURE_CLEANUP_AFTER_EXIT="+temporary);
            }
        }
        private static async Task VideoFrameAndRangeTests(string temporary)
        {
            QuickVideoBridgeTests();
            long start,end;
            Check(QuickVideoResource.Range("bytes=2-5",10,out start,out end)&&start==2&&end==5,"bounded media Range");
            Check(QuickVideoResource.Range("bytes=-3",10,out start,out end)&&start==7&&end==9,"suffix media Range");
            Check(QuickVideoResource.Range("bytes=8-",10,out start,out end)&&start==8&&end==9,"open media Range");
            foreach(string value in new[]{"bytes=-","bytes=-0","bytes=10-","bytes=5-2","bytes=0-1,4-5","bytes=999999999999999999999-"})
                Check(!QuickVideoResource.Range(value,10,out start,out end),"invalid media Range rejected "+value);
            foreach(string ext in new[]{".mp4",".m4v",".mov",".webm",".mkv",".avi"})Check(QuickVideoResource.Supports("synthetic"+ext),"video quick routing "+ext);
            string file=Path.Combine(temporary,"range-fixture.mp4");File.WriteAllBytes(file,new byte[]{0,1,2,3,4,5,6,7,8,9});
            using(var source=new QuickVideoFile(file))
            using(var slice=new QuickVideoStream(source,2,5,()=>false)) {
                var buffer=new byte[10];Check(slice.Read(buffer,0,10)==4 && buffer[0]==2 && buffer[3]==5,"response stream stays inside range");
                Check(slice.Read(buffer,0,10)==0,"response stream ends at selected byte");slice.Seek(-1,SeekOrigin.End);
                Check(slice.Read(buffer,0,1)==1&&buffer[0]==5,"range stream relative seek");
            }
            using(var window=new QuickReaderWindow(file,paths=>{},initialize:false)) {
                window.SetRegisteredReturn("file",new string('b',32));
                Check((string)Field(window,"returnSource")=="file" && (string)Field(window,"returnId")==new string('b',32),"quick window retains registered project identity independently of native path");
                window.SetRegisteredReturn("external",new string('c',32));
                Check((string)Field(window,"returnSource")=="external" && (string)Field(window,"returnId")==new string('c',32),"reused reader updates to the latest validated return identity");
                window.SetRegisteredReturn(null,null);
                Check(Field(window,"returnSource")==null && Field(window,"returnId")==null,"explicit shell open retains external-open return route");
                window.Show();await Task.Yield();var bounds=window.Bounds;
                var caption=window.StudioButton.Parent;
                Check(caption.Top==0 && caption.Visible,"workspace entry is in the top caption row");
                var buttons=caption.Controls.OfType<Button>().OrderBy(button=>button.Left).ToArray();
                Check(buttons.Length==4 && buttons[0]==window.StudioButton && buttons.All(button=>button.Text=="" && !String.IsNullOrEmpty(button.AccessibleName)),"caption uses four accessible vector buttons with entry before window controls");
                window.SetPlayerFullScreen(true);await Task.Yield();
                Check(window.FormBorderStyle==FormBorderStyle.None && !caption.Visible,"native fullscreen removes frame and caption controls");
                window.SetPlayerFullScreen(false);await Task.Yield();
                Check(window.Bounds==bounds && caption.Visible,"native fullscreen restores previous normal bounds");
                window.WindowState=FormWindowState.Maximized;window.SetPlayerFullScreen(true);window.SetPlayerFullScreen(false);await Task.Yield();
                Check(window.WindowState==FormWindowState.Maximized,"native fullscreen restores maximized state");window.Close();
            }
        }

        private static void QuickVideoBridgeTests()
        {
            string nonce=new string('a',32),id=new string('b',32),kind,parsed;
            VideoPlayback playback;
            var serializer=new JavaScriptSerializer();
            Func<Dictionary<string,object>> valid=()=>serializer.Deserialize<Dictionary<string,object>>(serializer.Serialize(new {
                action="open-quick-video",requestId=nonce,source="file",id=id,
                playback=new{time=12.25,playing=false,volume=0.3,muted=true,rate=1.5,loop=true}
            }));
            var message=valid();
            Check(QuickVideoBridge.TryRead(Hub.Url,Hub.Url,nonce,message,out kind,out parsed,out playback) && kind=="file" && parsed==id &&
                playback.time==12.25 && !playback.playing && playback.volume==0.3 && playback.muted && playback.rate==1.5 && playback.loop,"native handoff validates and preserves all six playback fields");
            message["source"]="external";
            Check(QuickVideoBridge.TryRead(Hub.Url,Hub.Url,nonce,message,out kind,out parsed,out playback) && kind=="external","external registered video capability accepted");
            foreach(string address in new[]{"https://127.0.0.1:1/","http://127.0.0.1:2/","http://localhost:1/","http://user@127.0.0.1:1/",Hub.Url+"quick-video.html",Hub.Url+"?path=test","https://example.invalid/"}) {
                Check(!QuickVideoBridge.TryRead(address,Hub.Url,nonce,valid(),out kind,out parsed,out playback),"untrusted sender rejected "+address);
                Check(!QuickVideoBridge.TryRead(Hub.Url,address,nonce,valid(),out kind,out parsed,out playback),"untrusted current page rejected "+address);
            }
            Check(!QuickVideoBridge.TryRead(Hub.Url,Hub.Url,null,valid(),out kind,out parsed,out playback),"unsolicited handoff rejected");
            Check(!QuickVideoBridge.TryRead(Hub.Url,Hub.Url,new string('c',32),valid(),out kind,out parsed,out playback),"replayed or mismatched nonce rejected");
            message=valid();message["path"]="C:\\private.mp4";
            Check(!QuickVideoBridge.TryRead(Hub.Url,Hub.Url,nonce,message,out kind,out parsed,out playback),"page supplied path rejected");
            foreach(string name in new[]{"id","source","requestId","action"}) {
                message=valid();message[name]="../arbitrary";
                Check(!QuickVideoBridge.TryRead(Hub.Url,Hub.Url,nonce,message,out kind,out parsed,out playback),"invalid identity field rejected "+name);
            }
            foreach(var pair in new[]{
                new KeyValuePair<string,object>("time",-1D),new KeyValuePair<string,object>("time",Double.NaN),
                new KeyValuePair<string,object>("volume",2D),new KeyValuePair<string,object>("rate",0D),
                new KeyValuePair<string,object>("rate",Double.PositiveInfinity),new KeyValuePair<string,object>("volume","0.5"),
                new KeyValuePair<string,object>("playing",1),new KeyValuePair<string,object>("muted","false"),new KeyValuePair<string,object>("loop",null)}) {
                message=valid();((Dictionary<string,object>)message["playback"])[pair.Key]=pair.Value;
                Check(!QuickVideoBridge.TryRead(Hub.Url,Hub.Url,nonce,message,out kind,out parsed,out playback),"invalid playback value rejected "+pair.Key);
            }
            message=valid();((Dictionary<string,object>)message["playback"]).Remove("loop");
            Check(!QuickVideoBridge.TryRead(Hub.Url,Hub.Url,nonce,message,out kind,out parsed,out playback),"incomplete playback state rejected");
            foreach(var pair in new[]{Tuple.Create("file","../private.mp4"),Tuple.Create("path",id),Tuple.Create((string)null,id),Tuple.Create("external",(string)null)}) {
                bool rejected=false;try{QuickVideoBridge.ValidateReturnIdentity(pair.Item1,pair.Item2);}catch(InvalidDataException){rejected=true;}
                Check(rejected,"invalid return identity rejected");
            }
        }

        private static async Task Run(string temporary,bool readerZoomOnly=false)
        {
            CoreWebView2Environment.SetLoaderDllFolderPath(Program.LoaderFolder);
            if(!readerZoomOnly) {
            await JunctionPaths(temporary);
            await VideoFrameAndRangeTests(temporary);
            string runtimeRoot=Path.Combine(Hub.Root,"runtime");
            string synthetic=CreateVideoFixture(temporary,runtimeRoot);
            await NativeQuickVideoTests(synthetic,Path.Combine(runtimeRoot,"webview2"));
            await NativeReviewFrameUiTests(synthetic,Path.Combine(runtimeRoot,"webview2"),temporary);
            }
            string file=Path.Combine(temporary,"中文 阅览.md");
            string original="# 中文标题\r\n\r\n正文 **加粗**\r\n\r\n<script>window.injected=true</script>\r\n![remote](https://example.invalid/image.png)\r\n";
            foreach(var encoding in new Encoding[] { new UTF8Encoding(true),new UnicodeEncoding(false,true),new UnicodeEncoding(true,true),Encoding.GetEncoding(54936) })
            {
                File.WriteAllText(file,original,encoding);
                byte[] before=File.ReadAllBytes(file);
                Check(QuickReaderDocument.Read(file)==original,"exact Chinese text and mixed formatting decoded "+encoding.WebName);
                Check(before.SequenceEqual(File.ReadAllBytes(file)),"reader never rewrites source "+encoding.WebName);
            }
            foreach(string ext in new[]{".md",".MARKDOWN",".txt",".json",".csv",".srt",".vtt",".xmind",".XMIND"})Check(QuickReaderDocument.Supports("note"+ext),"quick routing "+ext);
            foreach(string ext in new[]{".docx",".pdf",".html",".svg",".png",".excalidraw"})Check(!QuickReaderDocument.Supports("note"+ext),"workspace routing "+ext);
            string large=Path.Combine(temporary,"large.txt");
            using(var stream=File.Create(large))stream.SetLength(QuickReaderDocument.MaximumBytes+1);
            bool rejected=false;try { QuickReaderDocument.Read(large); } catch(InvalidDataException){rejected=true;}
            Check(rejected,"oversized file rejected before reading content");
            string binary=Path.Combine(temporary,"binary.txt");File.WriteAllBytes(binary,new byte[]{65,0,66});
            rejected=false;try { QuickReaderDocument.Read(binary); } catch(InvalidDataException){rejected=true;}
            Check(rejected,"binary disguised as text rejected");
            File.WriteAllText(file,original,new UTF8Encoding(true));
            byte[] saved=File.ReadAllBytes(file);
            string[] handed=null;
            using(var window=new QuickReaderWindow(file,paths=>handed=paths,initialize:false))
            {
                // Initialize without Shown to retain explicit completion in the test.
                window.Show();await Task.Yield();
                await AwaitReaderTask(window.InitializeAsync());
                Console.WriteLine("READER_STATUS "+((Label)Field(window,"loading")).Text);
                var web=(WebView2)Field(window,"web");
                Check(web.CoreWebView2!=null,"reader browser initialized");
                Check(web.CoreWebView2.Settings.AreBrowserAcceleratorKeysEnabled && web.CoreWebView2.Settings.IsZoomControlEnabled,
                    "text reader retains native keyboard accelerators and zoom routing");
                DateTime until=DateTime.UtcNow.AddSeconds(15);
                while(DateTime.UtcNow<until)
                {
                    await Task.Yield();await Task.Delay(30);
                    if(await ReaderScript(web,"!!document.querySelector('#document h1')")=="true")break;
                }
                Console.WriteLine("READER_DOM "+await ReaderScript(web,"JSON.stringify({text:document.body.innerText.slice(0,300),html:document.documentElement.outerHTML.slice(0,200),ready:typeof window.YingXuPreview,url:location.href})"));
                if(File.Exists(Path.Combine(Hub.Data,"desktop.log")))Console.WriteLine(File.ReadAllText(Path.Combine(Hub.Data,"desktop.log")));
                Console.WriteLine("READER_AFTER_NAV "+((Label)Field(window,"loading")).Text);
                Check(new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<string>(await ReaderScript(web,"document.querySelector('#document h1').textContent"))=="中文标题","real WebView renders Markdown heading");
                Check(new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<string>(await ReaderScript(web,"document.querySelector('#document strong').textContent"))=="加粗","real WebView renders Markdown emphasis");
                Check(await ReaderScript(web,"!!window.injected || !!document.querySelector('#document img')")=="false","HTML and remote images cannot execute or load");
                Check(await ReaderScript(web,"document.querySelector('#document').isContentEditable")=="false","quick reader is readonly");
                Check(await ReaderScript(web,"getComputedStyle(document.querySelector('#document')).userSelect!=='none'")=="true",
                    "readonly text remains selectable for copy");
                await ReaderScript(web,"document.querySelector('#find').click()");
                Check(await ReaderScript(web,"!document.querySelector('.document-search').hidden && document.activeElement.matches('[data-document-query]')")=="true",
                    "document search remains reachable and focuses its input");
                await ReaderScript(web,"document.querySelector('[data-document-close]').click()");
                Check(await ReaderScript(web,"document.querySelector('.document-search').hidden")=="true","document search closes without changing the source");
                await ReaderScript(web,"document.querySelector('#mode').click()");
                Check(await ReaderScript(web,"document.querySelector('#document').textContent.includes('<script>window.injected=true</script>')")=="true","source mode retains literal text");
                var zoom=(Button)Field(window,"zoom");
                var zoomMenu=(ContextMenuStrip)Field(window,"zoomMenu");
                var plus=(ToolStripMenuItem)Field(window,"larger");
                var minus=(ToolStripMenuItem)Field(window,"smaller");
                Check(!window.Controls.OfType<ToolStrip>().Any(),"reader has no second native toolbar row");
                Check(zoom.Parent==window.StudioButton.Parent && zoom.Right<=window.StudioButton.Left && zoom.Text=="100%","compact percentage shares caption before workspace entry");
                Check(zoom.AccessibleName.Contains("只读") && zoomMenu.Items.Count==3,"readonly status and all zoom actions remain accessible");
                zoom.PerformClick();await Task.Yield();
                Check(zoomMenu.Visible,"percentage opens the native zoom menu");
                Check(zoomMenu.AutoClose,"native zoom menu retains outside-click and Escape dismissal");
                zoomMenu.Close();await Task.Yield();
                Check(!zoomMenu.Visible,"zoom menu closes without changing scale");
                for(int i=0;i<5;i++)plus.PerformClick();
                until=DateTime.UtcNow.AddSeconds(3);
                while(zoom.Text!="150%" && DateTime.UtcNow<until) { await Task.Yield();await Task.Delay(20); }
                Console.WriteLine("ZOOM "+web.ZoomFactor+" "+zoom.Text);
                Check(Math.Abs(web.ZoomFactor-1.5)<0.01 && zoom.Text=="150%","zoom changes text scale and caption indicator");
                for(int i=0;i<30;i++)plus.PerformClick();
                Check(Math.Abs(web.ZoomFactor-3)<0.01 && !plus.Enabled && zoom.Text=="300%","zoom menu clamps and disables its upper bound");
                for(int i=0;i<40;i++)minus.PerformClick();
                Check(Math.Abs(web.ZoomFactor-0.5)<0.01 && !minus.Enabled && zoom.Text=="50%","zoom menu clamps and disables its lower bound");
                zoomMenu.Items[2].PerformClick();await Task.Yield();
                Check(Math.Abs(web.ZoomFactor-1)<0.01 && zoom.Text=="100%" && plus.Enabled && minus.Enabled,"reset restores scale and both menu actions");
                // The API setter does not raise ZoomFactorChanged. Exercise the
                // actual browser host input path without global keyboard/mouse input.
                double beforeGesture=web.ZoomFactor;int zoomEvents=0;
                EventHandler<EventArgs> observedZoom=delegate { zoomEvents++; };
                web.ZoomFactorChanged+=observedZoom;
                try {
                    var elapsed=Stopwatch.StartNew();
                    await NativeZoomWheel(web);
                    while(elapsed.ElapsedMilliseconds<3000 && (zoomEvents==0 ||
                        Math.Abs(web.ZoomFactor-beforeGesture)<.001 || zoom.Text!=Math.Round(web.ZoomFactor*100)+"%")) {
                        await Task.Yield();await Task.Delay(20);
                    }
                    Console.WriteLine("ZOOM_GESTURE path=owned-hwnd events="+zoomEvents+" before="+beforeGesture+" actual="+web.ZoomFactor+" caption="+zoom.Text+" elapsed_ms="+elapsed.ElapsedMilliseconds);
                    Check(zoomEvents>0 && Math.Abs(web.ZoomFactor-beforeGesture)>.001 && zoom.Text==Math.Round(web.ZoomFactor*100)+"%",
                        "browser-originated zoom changes update the caption indicator");
                } finally { web.ZoomFactorChanged-=observedZoom; }
                zoomMenu.Items[2].PerformClick();
                var caption=window.StudioButton.Parent;
                var title=caption.Controls.OfType<Label>().Single();
                string previousTitle=window.Text;Size previousSize=window.ClientSize;
                window.Text=new string('长',120)+".md · 映序快速阅览";
                foreach(int width in new[]{520,700,920}) {
                    window.ClientSize=new Size(width,500);await Task.Yield();
                    Check(title.AutoEllipsis && title.Right<zoom.Left && zoom.Right<=window.StudioButton.Left &&
                        caption.Controls.OfType<Button>().All(item=>item.Left>=0 && item.Right<=caption.Width),
                        "long title and caption controls do not overlap at width "+width);
                    Check(web.Top>=caption.Bottom,"document starts below the single caption at width "+width);
                }
                window.Text=previousTitle;window.ClientSize=previousSize;await Task.Yield();
                Check(window.MaximizeBox && window.FormBorderStyle==FormBorderStyle.Sizable,"reader has native resize and maximize controls");
                var button=window.StudioButton;
                Check(button.Parent is Panel && button.Right < button.Parent.Width,"workspace button is in the caption left of window controls");
                button.PerformClick();
                Check(handed!=null && handed.Length==1 && handed[0]==file,"workspace handoff keeps original file path");
                Check(!File.Exists(Path.Combine(Hub.Data,"server.pid.json")) && !Directory.Exists(Path.Combine(temporary,"projects")),"reader never starts project backend or scans projects");
                Check(saved.SequenceEqual(File.ReadAllBytes(file)),"native reader leaves BOM and source bytes intact");
                var browserExited=new TaskCompletionSource<bool>();
                web.CoreWebView2.Environment.BrowserProcessExited+=(sender,eventArgs)=>browserExited.TrySetResult(true);
                zoom.PerformClick();await Task.Yield();
                Check(zoomMenu.Visible,"reader close fixture includes an open zoom menu");
                window.Close();await Task.Yield();
                await AwaitReaderTask(browserExited.Task);
                Check(window.IsDisposed,"close destroys reader instead of hiding in tray");
                Check(zoomMenu.IsDisposed,"closing the reader disposes its native zoom menu");
            }
            if(readerZoomOnly)return;
            await NativeXMindWindowTests(temporary);
            // Observe the actual DesktopContext exit inside the same outer loop.
            Program.InitialFiles=new[]{file};
            using(var context=new DesktopContext(() => new StudioWindow(initialize:false,routed:true)))
            {
                var timer=new System.Windows.Forms.Timer { Interval=100 };
                var routeExited=new TaskCompletionSource<bool>();
                var routeActions=new TaskCompletionSource<bool>();
                context.ThreadExit+=(sender,eventArgs)=>routeExited.TrySetResult(true);
                timer.Tick += async delegate
                {
                    timer.Stop();
                    try {
                    var first=Application.OpenForms.OfType<QuickReaderWindow>().Single();
                    context.Open(new[]{file});
                    Check(Application.OpenForms.OfType<QuickReaderWindow>().Count()==1,"reopening the same file reuses its reader window");
                    Check(!Application.OpenForms.OfType<StudioWindow>().Any(),"file launch does not show the workspace");
                    context.OpenStudio(new[]{file});
                    var studio=Application.OpenForms.OfType<StudioWindow>().Single();
                    var studioCaption=studio.StudioButton.Parent;
                    Check(studioCaption.Visible && studioCaption.Top==0 && studio.StudioButton.AccessibleName=="快速播放当前视频","workspace caption exposes the independent quick video entry");
                    var studioBounds=studio.Bounds;
                    studio.SetPlayerFullScreen(true);await Task.Yield();
                    Check(studio.FormBorderStyle==FormBorderStyle.None && !studioCaption.Visible && !studio.Controls.OfType<StatusStrip>().Any(bar=>bar.Visible),"workspace fullscreen removes caption border and status controls");
                    studio.SetPlayerFullScreen(false);await Task.Yield();
                    Check(studio.Bounds==studioBounds && studioCaption.Visible && studio.Controls.OfType<StatusStrip>().All(bar=>bar.Visible),"workspace fullscreen restores bounds and all chrome");
                    var returning=new VideoPlayback{time=12.25,playing=true,volume=0.4,muted=false,rate=1.25,loop=true};
                    studio.OpenRegisteredVideo("file",new string('b',32),returning);
                    var returns=(Queue<Tuple<string,string,VideoPlayback>>)Field(studio,"registeredVideoReturns");
                    Check(returns.Count==1 && returns.Peek().Item1=="file" && returns.Peek().Item2==new string('b',32) && returns.Peek().Item3==returning,"registered return waits for desktop-ready without replacing identity or playback");
                    Check(((Queue<string[]>)Field(studio,"pendingFiles")).Count==1,"registered return does not create an external-open request");
                    context.OpenStudio(new[]{file});
                    Check(Application.OpenForms.OfType<StudioWindow>().Count()==1 && Application.OpenForms.OfType<StudioWindow>().Single()==studio,"handoff reuses the same workspace instance");
                    Check(((System.Collections.Generic.Queue<string[]>)Field(studio,"pendingFiles")).Count==2,"workspace queues both handoffs until its editor is ready");
                    context.Open(new[]{Path.Combine(temporary,"synthetic.pdf")});
                    Check(((System.Collections.Generic.HashSet<string[]>)Field(studio,"workspaceRequests")).Count==2,"non-text shell opens retain the existing document-only preference");
                    studio.GetType().GetField("exitApproved",BindingFlags.NonPublic|BindingFlags.Instance).SetValue(studio,true);
                    studio.Close();
                    Check(!first.IsDisposed,"closing workspace leaves quick readers available");
                    first.Close();
                    routeActions.TrySetResult(true);
                    } catch(Exception error) {
                        routeActions.TrySetException(error);
                        routeExited.TrySetException(error);
                    }
                };
                timer.Start();
                try {
                    var complete=Task.WhenAll(routeExited.Task,routeActions.Task);
                    if(await Task.WhenAny(complete,Task.Delay(25000))!=complete)
                        throw new TimeoutException("Owned routing context did not exit");
                    await complete;
                    Check(routeExited.Task.Result,"last reader raises the actual DesktopContext ThreadExit event");
                } finally { timer.Dispose(); }
                Check(!Application.OpenForms.OfType<QuickReaderWindow>().Any(),"last reader closes application context");
            }
        }
    }
}

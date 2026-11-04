using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace YingXu.Desktop
{
    // One process owns the file inbox. The workspace is created only on demand.
    internal sealed class DesktopContext : ApplicationContext
    {
        private readonly Control dispatcher = new Control();
        private readonly OpenInbox inbox;
        private readonly RegisteredWaitHandle activation;
        private readonly Dictionary<string,QuickReaderWindow> readers = new Dictionary<string,QuickReaderWindow>(StringComparer.OrdinalIgnoreCase);
        private StudioWindow studio;
        private readonly Func<StudioWindow> createStudio;
        private bool stopping;

        internal DesktopContext(Func<StudioWindow> factory = null)
        {
            createStudio=factory ?? (() => new StudioWindow(routed:true));
            IntPtr handle = dispatcher.Handle;
            inbox = new OpenInbox(Program.InstanceKey, paths => Dispatch(() => Open(paths)));
            activation = ThreadPool.RegisterWaitForSingleObject(Program.ActivateEvent,
                (value,timedOut) => { try { Dispatch(() => OpenStudio(new string[0])); } catch (IOException) { } }, null, Timeout.Infinite, false);
            dispatcher.BeginInvoke((Action)(() => Open(Program.InitialFiles ?? new string[0])));
        }

        private void Dispatch(Action action)
        {
            if (stopping || dispatcher.IsDisposed || Program.IncrementalInstalling) throw new IOException("映序正在退出或准备更新，请稍后重新打开。");
            try { dispatcher.BeginInvoke(action); }
            catch (InvalidOperationException) { throw new IOException("映序正在退出，请重新打开。"); }
        }

        internal void Open(string[] paths)
        {
            if(Program.IncrementalInstalling)throw new IOException("映序正在准备更新，请稍后重新打开。");
            if (paths.Length == 0) { OpenStudio(paths); return; }
            var full = new List<string>();
            foreach (string path in paths)
            {
                if (!QuickReaderDocument.Supports(path) && !QuickVideoResource.Supports(path)) { full.Add(path); continue; }
                QuickReaderWindow reader;
                if (!readers.TryGetValue(path,out reader))
                {
                    if (readers.Count >= 32) { MessageBox.Show("最多同时打开 32 个阅览窗口，请先关闭部分窗口。","映序"); continue; }
                    reader = new QuickReaderWindow(path,OpenStudio,openVideoStudio:OpenVideoStudio,openQuick:Open,openRegisteredStudio:OpenRegisteredVideoStudio);
                    readers.Add(path,reader);
                    reader.FormClosed += delegate { readers.Remove(path); FinishIfEmpty(); };
                    reader.Show();
                }
                if (reader.WindowState == FormWindowState.Minimized) reader.WindowState = FormWindowState.Normal;
                reader.Activate();
            }
            if (full.Count != 0) OpenWorkspace(full.ToArray(),false);
        }

        internal void OpenStudio(string[] paths) { OpenWorkspace(paths,true); }

        private void OpenVideoStudio(string[] paths,VideoPlayback playback) { OpenWorkspace(paths,true,playback); }

        private void OpenRegisteredVideoStudio(string source,string id,VideoPlayback playback)
        {
            EnsureStudio().OpenRegisteredVideo(source,id,playback);
        }

        private async Task OpenQuickVideo(string path,VideoPlayback playback,string source,string id)
        {
            if(stopping || Program.IncrementalInstalling)throw new IOException("映序正在退出或准备更新。");
            QuickVideoBridge.ValidateReturnIdentity(source,id);
            path=Hub.ValidateNativeFilePath(path);
            if(!QuickVideoResource.Supports(path))throw new InvalidDataException("请选择支持快速播放的视频文件。");
            QuickReaderWindow reader;
            bool created=false;
            if(!readers.TryGetValue(path,out reader)) {
                if(readers.Count>=32)throw new InvalidOperationException("最多同时打开 32 个阅览窗口，请先关闭部分窗口。");
                reader=new QuickReaderWindow(path,OpenStudio,openVideoStudio:OpenVideoStudio,openQuick:Open,playback:playback,openRegisteredStudio:OpenRegisteredVideoStudio);
                readers.Add(path,reader);
                created=true;
                reader.FormClosed+=delegate { readers.Remove(path);FinishIfEmpty(); };
                reader.Show();
            }
            reader.SetRegisteredReturn(source,id);
            try {
                await reader.WaitForVideoPage();
                if(reader.WindowState==FormWindowState.Minimized)reader.WindowState=FormWindowState.Normal;
                reader.Show();reader.Activate();
                if(!created && playback!=null)await reader.RestoreVideoPlayback(playback);
            } catch {
                // A timed-out new page must not start a second decoder later.
                if(created && !reader.IsDisposed)reader.Close();
                throw;
            }
        }

        private void OpenWorkspace(string[] paths,bool fullWorkspace,VideoPlayback playback=null)
        {
            EnsureStudio().OpenFromReader(paths,fullWorkspace,playback);
        }

        private StudioWindow EnsureStudio()
        {
            if (studio == null || studio.IsDisposed)
            {
                studio = createStudio();
                studio.OpenQuickVideo=OpenQuickVideo;
                studio.FormClosed += delegate { studio = null; FinishIfEmpty(); };
                studio.Show();
            }
            return studio;
        }

        private void FinishIfEmpty()
        {
            if (studio == null && readers.Count == 0) ExitThread();
        }

        protected override void ExitThreadCore()
        {
            stopping = true;
            activation.Unregister(null);
            inbox.Dispose();
            dispatcher.Dispose();
            base.ExitThreadCore();
        }
    }

    internal sealed class VideoPlayback
    {
        public double time; public bool playing; public double volume; public bool muted; public double rate; public bool loop;
    }

    // Accept capabilities (registered IDs) from one solicited top-level page,
    // never paths. The backend re-resolves IDs before the native reader opens.
    internal static class QuickVideoBridge
    {
        internal static bool IsStudioPage(string address)
        {
            Uri uri;
            return Hub.IsLocalPage(address,Hub.Url) && Uri.TryCreate(address,UriKind.Absolute,out uri) &&
                (uri.AbsolutePath=="/" || uri.AbsolutePath=="/index.html") && uri.Query.Length==0;
        }
        internal static bool ValidId(string value) { return value!=null && Regex.IsMatch(value,"\\A[a-f0-9]{32}\\z"); }
        internal static void ValidateReturnIdentity(string source,string id)
        {
            if(source==null && id==null)return; // Explicit file picker / shell open.
            if((source!="file" && source!="external") || !ValidId(id))throw new InvalidDataException("返回工作台的视频标识不正确。");
        }
        private static bool Number(Dictionary<string,object> values,string key,double minimum,double maximum,out double number)
        {
            number=0;object value;
            if(!values.TryGetValue(key,out value) || !(value is int || value is long || value is decimal || value is double || value is float))return false;
            try { number=Convert.ToDouble(value); } catch { return false; }
            return !Double.IsNaN(number) && !Double.IsInfinity(number) && number>=minimum && number<=maximum;
        }
        internal static bool TryRead(string source,string currentSource,string expected,Dictionary<string,object> message,out string kind,out string id,out VideoPlayback playback)
        {
            kind=null;id=null;playback=null;
            if(!IsStudioPage(source) || !IsStudioPage(currentSource) || !ValidId(expected) || message==null || message.Count!=5)return false;
            object action,request,rawKind,rawId,rawPlayback;
            if(!message.TryGetValue("action",out action) || (action as string)!="open-quick-video" ||
                !message.TryGetValue("requestId",out request) || (request as string)!=expected ||
                !message.TryGetValue("source",out rawKind) || !message.TryGetValue("id",out rawId) ||
                !message.TryGetValue("playback",out rawPlayback))return false;
            kind=rawKind as string;id=rawId as string;
            if((kind!="file" && kind!="external") || !ValidId(id))return false;
            var state=rawPlayback as Dictionary<string,object>;
            object playing,muted,loop;double time,volume,rate;
            if(state==null || state.Count!=6 || !Number(state,"time",0,Double.MaxValue,out time) ||
                !Number(state,"volume",0,1,out volume) || !Number(state,"rate",0.25,3,out rate) ||
                !state.TryGetValue("playing",out playing) || !(playing is bool) ||
                !state.TryGetValue("muted",out muted) || !(muted is bool) ||
                !state.TryGetValue("loop",out loop) || !(loop is bool))return false;
            playback=new VideoPlayback{time=time,playing=(bool)playing,volume=volume,muted=(bool)muted,rate=rate,loop=(bool)loop};return true;
        }
        internal static string Resolve(string kind,string id)
        {
            if(!ValidId(id))throw new InvalidDataException("视频标识不正确。");
            string path;
            if(kind=="file")path=Hub.NativeFilePath(id);
            else if(kind=="external") {
                var detail=DesktopApi.Request("/api/external/"+id);object value,rawPath;
                if(!detail.TryGetValue("id",out value) || (value as string)!=id ||
                    !detail.TryGetValue("kind",out value) || (value as string)!="video" ||
                    !detail.TryGetValue("external",out value) || !(value is bool) || !(bool)value ||
                    !detail.TryGetValue("path",out rawPath) || !(rawPath is string))throw new InvalidDataException("外部视频登记已失效，请重新打开。");
                path=Hub.ValidateNativeFilePath((string)rawPath);
            } else throw new InvalidDataException("视频来源不正确。");
            if(!QuickVideoResource.Supports(path))throw new InvalidDataException("当前文件不支持快速视频播放。");
            return path;
        }
    }

    internal static class QuickReaderDocument
    {
        internal const int MaximumBytes = 8 * 1024 * 1024;
        internal static bool Supports(string path)
        {
            switch (Path.GetExtension(path).ToLowerInvariant())
            {
                case ".md": case ".markdown": case ".txt": case ".json":
                case ".csv": case ".srt": case ".vtt": case ".xmind": return true;
                default: return false;
            }
        }

        internal static string Read(string path)
        {
            path = Hub.ResolveOpenedFilePath(path);
            if (!Supports(path) || QuickXMindDocument.Supports(path)) throw new InvalidDataException("此类型不是普通文本，请使用对应的文档阅览器。");
            byte[] raw;
            using (var stream = new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite | FileShare.Delete))
            {
                if (stream.Length > MaximumBytes) throw new InvalidDataException("此文件超过 8 MiB，请在映序主端中打开。");
                using (var buffer = new MemoryStream())
                {
                    byte[] chunk = new byte[65536]; int count;
                    while ((count = stream.Read(chunk,0,chunk.Length)) > 0)
                    {
                        if (buffer.Length + count > MaximumBytes) throw new InvalidDataException("文件过大，请在映序主端中打开。");
                        buffer.Write(chunk,0,count);
                    }
                    raw = buffer.ToArray();
                }
            }
            // Preserve the exact source; decoding and rendering never write it back.
            string text;
            if (raw.Length >= 4 && raw[0]==255 && raw[1]==254 && raw[2]==0 && raw[3]==0)
                text = new UTF32Encoding(false,true,true).GetString(raw,4,raw.Length-4);
            else if (raw.Length >= 4 && raw[0]==0 && raw[1]==0 && raw[2]==254 && raw[3]==255)
                text = new UTF32Encoding(true,true,true).GetString(raw,4,raw.Length-4);
            else if (raw.Length >= 2 && raw[0]==255 && raw[1]==254)
                text = new UnicodeEncoding(false,true,true).GetString(raw,2,raw.Length-2);
            else if (raw.Length >= 2 && raw[0]==254 && raw[1]==255)
                text = new UnicodeEncoding(true,true,true).GetString(raw,2,raw.Length-2);
            else
            {
                int skip = raw.Length>=3 && raw[0]==239 && raw[1]==187 && raw[2]==191 ? 3 : 0;
                try { text = new UTF8Encoding(false,true).GetString(raw,skip,raw.Length-skip); }
                catch (DecoderFallbackException) { text = Encoding.GetEncoding(54936,EncoderFallback.ExceptionFallback,DecoderFallback.ExceptionFallback).GetString(raw); }
            }
            if (text.IndexOf('\0') >= 0) throw new InvalidDataException("文件包含非文本内容，请在映序主端中打开。");
            return text;
        }

        internal static string Resource(string name)
        {
            using (var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
            using (var reader = new StreamReader(stream,Encoding.UTF8)) return reader.ReadToEnd();
        }
        internal static string Html()
        {
            return Resource("quick-reader.html").Replace("/*READER_STYLE*/",Resource("quick-reader.css")+"\n"+Resource("document-search.css"))
                .Replace("/*READER_SCRIPTS*/",Resource("obsidian-images.js")+"\n"+Resource("markdown-preview.js")+"\n"+Resource("document-search.js")+"\n"+Resource("quick-reader.js"));
        }
    }

    internal sealed class QuickReaderWindow : QuickWindowChrome
    {
        private readonly string path;
        private readonly bool video;
        private readonly bool xmind;
        private readonly WebView2 web;
        private readonly Label loading;
        private volatile bool closed;
        private QuickVideoFile videoFile;
        private readonly Button zoom;
        private readonly ContextMenuStrip zoomMenu;
        private readonly ToolStripMenuItem smaller,larger;
        private readonly TaskCompletionSource<bool> videoReady = new TaskCompletionSource<bool>();
        private readonly Action<string[]> openQuick;
        private readonly VideoPlayback initialPlayback;
        private string returnSource,returnId;
        private bool videoFailed,choosingVideo,pageFailed;
        private readonly System.Diagnostics.Stopwatch startup = System.Diagnostics.Stopwatch.StartNew();

        internal QuickReaderWindow(string file,Action<string[]> openStudio, bool initialize = true,Action<string[],VideoPlayback> openVideoStudio=null,Action<string[]> openQuick=null,VideoPlayback playback=null,Action<string,string,VideoPlayback> openRegisteredStudio=null)
        {
            this.openQuick=openQuick;initialPlayback=playback;
            path = Hub.ResolveOpenedFilePath(file);
            video=QuickVideoResource.Supports(path);
            xmind=QuickXMindDocument.Supports(path);
            Text = Path.GetFileName(file) + (video?" · 映序快速播放":" · 映序快速阅览");
            AutoScaleMode = AutoScaleMode.Dpi;
            MinimumSize = new Size(520,420);
            ClientSize = video?new Size(1040,640):new Size(920,760);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.White;
            Font = new Font("Microsoft YaHei UI",10F);
            using (var source = Assembly.GetExecutingAssembly().GetManifestResourceStream("brand.ico")) Icon = new Icon(source);
            web = new WebView2 { Dock=DockStyle.Fill,DefaultBackgroundColor=video?Color.Black:Color.White };
            loading = new Label { Dock=DockStyle.Fill,Text=video?"正在打开视频…":xmind?"正在打开思维导图…":"正在打开文本…",TextAlign=ContentAlignment.MiddleCenter };
            if(!video) {
                zoom=AddCaptionDocumentAction("100%","只读 · 缩放 100% · 点击调整");
                zoom.Enabled=false;
                zoomMenu=new ContextMenuStrip { Font=Font,ShowImageMargin=false };
                smaller=new ToolStripMenuItem("缩小");smaller.ShortcutKeyDisplayString="Ctrl+−";
                larger=new ToolStripMenuItem("放大");larger.ShortcutKeyDisplayString="Ctrl++";
                var reset=new ToolStripMenuItem("恢复 100%");reset.ShortcutKeyDisplayString="Ctrl+0";
                smaller.Click+=delegate { ChangeZoom(-0.1); };
                larger.Click+=delegate { ChangeZoom(0.1); };
                reset.Click+=delegate { SetZoom(1); };
                zoomMenu.Items.AddRange(new ToolStripItem[]{smaller,larger,reset});
                zoom.Click+=delegate { if(zoomMenu.Visible)zoomMenu.Close();else { UpdateZoom();zoomMenu.Show(zoom,new Point(0,zoom.Height)); } };
                zoomMenu.Closed+=(sender,e)=> { if(!closed && !pageFailed && !web.IsDisposed && ActiveForm==this &&
                    (e.CloseReason==ToolStripDropDownCloseReason.ItemClicked || e.CloseReason==ToolStripDropDownCloseReason.Keyboard))web.Focus(); };
            }
            StudioButton.Click += async delegate
            {
                StudioButton.Enabled=false;
                try {
                    if(video && web.CoreWebView2!=null) {
                        string value=await web.CoreWebView2.ExecuteScriptAsync("typeof window.yingxuQuickVideoState==='function'?window.yingxuQuickVideoState():null");
                        if(closed)return;
                        SetPlayerFullScreen(false);
                        var snapshot=new JavaScriptSerializer().Deserialize<VideoPlayback>(value);
                        if(snapshot==null)throw new InvalidOperationException("播放状态尚未就绪，请稍后返回工作台。");
                        if(returnSource!=null && openRegisteredStudio!=null) {openRegisteredStudio(returnSource,returnId,snapshot);return;}
                        if(openVideoStudio!=null) {openVideoStudio(new[]{Hub.ResolveOpenedFilePath(path)},snapshot);return;}
                    }
                    openStudio(new[] { Hub.ResolveOpenedFilePath(path) });
                }
                catch (Exception error) { if(!closed)MessageBox.Show(this,error.Message,"映序",MessageBoxButtons.OK,MessageBoxIcon.Warning); }
                finally { if(!closed)StudioButton.Enabled=true; }
            };
            Controls.Add(web); Controls.Add(loading);
            FinishCaptionLayout();
            Resize+=delegate { if(video && WindowState==FormWindowState.Minimized && web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsJson("{\"action\":\"pause\"}"); };
            if (initialize) Shown += async delegate { await InitializeAsync(); };
            FormClosed += delegate { closed=true;videoReady.TrySetResult(false); web.Dispose(); if(videoFile!=null)videoFile.Dispose(); };
        }

        internal void SetRegisteredReturn(string source,string id)
        {
            QuickVideoBridge.ValidateReturnIdentity(source,id);
            returnSource=source;returnId=id;
        }

        internal async Task WaitForVideoPage()
        {
            if(!video || closed || videoFailed || await Task.WhenAny(videoReady.Task,Task.Delay(15000))!=videoReady.Task || !await videoReady.Task)
                throw new IOException("快速播放窗口未能就绪，请重新打开。");
            if(closed || videoFailed)throw new IOException("快速播放窗口已不可用，请重新打开。");
        }
        internal async Task RestoreVideoPlayback(VideoPlayback playback)
        {
            await WaitForVideoPage();
            if(closed || videoFailed)throw new IOException("快速播放窗口已关闭，请重新打开。");
            web.CoreWebView2.PostWebMessageAsJson(new JavaScriptSerializer().Serialize(new{action="restore-playback",playback=playback}));
        }
        private void ChooseVideo()
        {
            if(!video || openQuick==null || closed || choosingVideo || Program.IncrementalInstalling)return;
            choosingVideo=true;
            try {
                using(var dialog=new OpenFileDialog{Title="快速播放视频",Multiselect=false,Filter="视频文件|*.mp4;*.m4v;*.mov;*.webm;*.mkv;*.avi"})
                    if(dialog.ShowDialog(this)==DialogResult.OK) {
                        string file=Hub.ResolveOpenedFilePath(dialog.FileName);
                        if(!QuickVideoResource.Supports(file))throw new InvalidDataException("请选择视频文件。");
                        if(web.CoreWebView2!=null)web.CoreWebView2.PostWebMessageAsJson("{\"action\":\"pause\"}");
                        openQuick(new[]{file});
                    }
            } catch(Exception error) { MessageBox.Show(this,error.Message,"映序",MessageBoxButtons.OK,MessageBoxIcon.Warning); }
            finally { choosingVideo=false; }
        }

        private void ChangeZoom(double delta)
        {
            if(web.CoreWebView2!=null)SetZoom(web.ZoomFactor+delta);
        }
        private void PostCopyResult(string requestId,bool ok,string message=null)
        {
            try
            {
                if(closed || web.IsDisposed || web.CoreWebView2==null)return;
                web.CoreWebView2.PostWebMessageAsJson(new JavaScriptSerializer().Serialize(new { action="copy-result", requestId=requestId, ok=ok, message=message }));
            }
            catch(System.Runtime.InteropServices.ExternalException) { }
            catch(InvalidOperationException) { }
        }
        private void SetZoom(double value)
        {
            if(web.CoreWebView2==null || closed || pageFailed)return;
            web.ZoomFactor=Math.Max(0.5,Math.Min(3,value));
            UpdateZoom();
        }
        private void UpdateZoom()
        {
            if(zoom==null || closed || pageFailed || web.CoreWebView2==null)return;
            zoom.Text=Math.Round(web.ZoomFactor*100)+"%";
            SetCaptionDocumentDescription("只读 · 缩放 "+zoom.Text+" · 点击调整");
            smaller.Enabled=web.ZoomFactor>0.5;
            larger.Enabled=web.ZoomFactor<3;
        }
        private void ShowFailure(string message)
        {
            if(closed || IsDisposed)return;
            pageFailed=true;videoFailed=true;videoReady.TrySetResult(false);
            SetPlayerFullScreen(false);
            if(zoomMenu!=null)zoomMenu.Close();
            if(zoom!=null)zoom.Enabled=false;
            // WebView2 owns a native child surface. A visible Label and its AX
            // text do not prove it can paint over that surface; remove it first.
            web.Hide();
            loading.Text=message;loading.Show();loading.BringToFront();
        }
        protected override void Dispose(bool disposing)
        {
            if(disposing) { closed=true;if(zoomMenu!=null)zoomMenu.Dispose(); }
            base.Dispose(disposing);
        }

        private void InitializeVideo(CoreWebView2Environment environment)
        {
            var core=web.CoreWebView2;
            videoFile=new QuickVideoFile(Hub.ResolveOpenedFilePath(path));
            string pageUri="https://yingxu-reader.invalid/"+Guid.NewGuid().ToString("N")+"/index.html";
            string mediaUri=new Uri(new Uri(pageUri),"media").AbsoluteUri;
            string html=QuickReaderDocument.Resource("quick-video.html")
                .Replace("/*VIDEO_STYLE*/",QuickReaderDocument.Resource("video-player.css"))
                .Replace("/*VIDEO_SCRIPTS*/",QuickReaderDocument.Resource("video-player.js")+"\n"+QuickReaderDocument.Resource("quick-video.js"));
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
            core.WebResourceRequested+=(sender,e)=> {
                string uri=e.Request.Uri,method=e.Request.Method;
                if(uri==pageUri && method=="GET") {
                    e.Response=environment.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes(html)),200,"OK","Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");return;
                }
                if(uri!=mediaUri || (method!="GET" && method!="HEAD")) { e.Response=environment.CreateWebResourceResponse(null,403,"Blocked","");return; }
                try {
                    long length=videoFile.Length,start,end;
                    string range=e.Request.Headers.Contains("Range")?e.Request.Headers.GetHeader("Range"):null;
                    if(!QuickVideoResource.Range(range,length,out start,out end)) {
                        e.Response=environment.CreateWebResourceResponse(null,416,"Range Not Satisfiable","Content-Range: bytes */"+length+"\r\nContent-Length: 0");return;
                    }
                    bool partial=!String.IsNullOrEmpty(range);
                    string headers="Content-Type: "+QuickVideoResource.Mime(path)+"\r\nAccept-Ranges: bytes\r\nCache-Control: no-store\r\nContent-Length: "+Math.Max(0,end-start+1);
                    if(partial)headers+="\r\nContent-Range: bytes "+start+"-"+end+"/"+length;
                    e.Response=environment.CreateWebResourceResponse(method=="HEAD"?null:new QuickVideoStream(videoFile,start,end,()=>closed),partial?206:200,partial?"Partial Content":"OK",headers);
                } catch(Exception error) { Hub.Log("quick_video_stream "+error.Message);e.Response=environment.CreateWebResourceResponse(null,404,"Unavailable",""); }
            };
            core.NavigationStarting+=(sender,e)=>{if(e.Uri!=pageUri)e.Cancel=true;};
            core.FrameNavigationStarting+=(sender,e)=>{e.Cancel=true;};
            core.NewWindowRequested+=(sender,e)=>{e.Handled=true;};
            core.PermissionRequested+=(sender,e)=>{e.State=CoreWebView2PermissionState.Deny;};
            core.DownloadStarting+=(sender,e)=>{e.Cancel=true;};
            core.WebMessageReceived+=(sender,e)=> {
                if(closed || e.Source!=pageUri || core.Source!=pageUri || e.WebMessageAsJson.Length>128)return;
                try {
                    var request=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);object action;
                    if(request!=null && request.Count==1 && request.TryGetValue("action",out action) && (action as string)=="choose-video")ChooseVideo();
                } catch(ArgumentException) { } catch(InvalidOperationException) { }
            };
            core.ContainsFullScreenElementChanged+=delegate { SetPlayerFullScreen(core.ContainsFullScreenElement); };
            core.ProcessFailed+=delegate { ShowFailure("播放窗口暂时不可用，请重新打开。"); };
            core.NavigationCompleted+=(sender,e)=> {
                if(closed || pageFailed)return;
                if(!e.IsSuccess){ShowFailure("视频页面加载失败，请重新打开。");return;}
                core.PostWebMessageAsJson(new JavaScriptSerializer().Serialize(new {action="open-video",name=Path.GetFileName(path),src=mediaUri,playback=initialPlayback}));
                loading.Hide();web.Focus();videoReady.TrySetResult(true);
            };
            core.Navigate(pageUri);
        }

        internal async Task InitializeAsync()
        {
            try
            {
                var content = Task.Run<object>(() => video ? null : xmind ? (object)QuickXMindDocument.Read(path) : QuickReaderDocument.Read(path));
                // Observe file errors even if browser initialization fails or the window closes.
                content.ContinueWith(t => { var ignored=t.Exception; },TaskContinuationOptions.OnlyOnFaulted);
                string folder = Hub.BundledBrowserFolder();
                if (Environment.GetEnvironmentVariable("YINGXU_WEBVIEW2_MODE") != "bundled")
                {
                    try
                    {
                        string installed=CoreWebView2Environment.GetAvailableBrowserVersionString();
                        if (folder==null || CoreWebView2Environment.CompareBrowserVersions(installed,CoreWebView2Environment.GetAvailableBrowserVersionString(folder))>=0) folder=null;
                    }
                    catch (WebView2RuntimeNotFoundException) { }
                }
                if (folder!=null) await Task.Run(() => Hub.PrepareBrowserFolder(folder));
                if (closed) return;
                var environment=await CoreWebView2Environment.CreateAsync(folder,Path.Combine(Hub.Cache,"WebView2"),new CoreWebView2EnvironmentOptions { Language="zh-CN",AdditionalBrowserArguments="--autoplay-policy=no-user-gesture-required" });
                if (closed) return;
                await web.EnsureCoreWebView2Async(environment);
                if (closed) return;
                var core=web.CoreWebView2;
                core.Profile.PreferredColorScheme=CoreWebView2PreferredColorScheme.Light;
                core.Settings.AreDevToolsEnabled=false;
                core.Settings.AreHostObjectsAllowed=false;
                core.Settings.AreBrowserAcceleratorKeysEnabled=!video;
                core.Settings.IsWebMessageEnabled=true;
                core.Settings.IsPasswordAutosaveEnabled=false;
                core.Settings.IsGeneralAutofillEnabled=false;
                core.Settings.IsStatusBarEnabled=false;
                core.Settings.AreDefaultContextMenusEnabled=false;
                if(video) { InitializeVideo(environment); return; }
                string html=xmind?QuickXMindDocument.Html():QuickReaderDocument.Html();
                string pageUri="data:text/html;charset=utf-8;base64,"+Convert.ToBase64String(Encoding.UTF8.GetBytes(html));
                core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += (sender,e) => { if(e.Request.Uri!="about:blank" && e.Request.Uri!=pageUri)e.Response=environment.CreateWebResourceResponse(null,403,"Blocked",""); };
                core.NavigationStarting += (sender,e) => { if(e.Uri!="about:blank" && e.Uri!=pageUri)e.Cancel=true; };
                core.FrameNavigationStarting += (sender,e) => { e.Cancel=true; };
                core.NewWindowRequested += (sender,e) => { e.Handled=true; };
                core.PermissionRequested += (sender,e) => { e.State=CoreWebView2PermissionState.Deny; };
                core.DownloadStarting += (sender,e) => { e.Cancel=true; };
                if(xmind)core.WebMessageReceived += (sender,e) =>
                {
                    if(closed || ActiveForm!=this || (e.Source!="about:blank" && e.Source!=pageUri) || e.Source!=core.Source || e.WebMessageAsJson.Length>32768)return;
                    string requestId=null;
                    try
                    {
                        var message=new JavaScriptSerializer { MaxJsonLength=32768,RecursionLimit=4 }.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
                        object action,value,request;
                        if(message==null || message.Count!=3 || !message.TryGetValue("action",out action) || (action as string)!="copy-xmind" || !message.TryGetValue("text",out value) || !message.TryGetValue("requestId",out request))return;
                        requestId=request as string;
                        if(requestId==null || !Regex.IsMatch(requestId,"\\A[a-f0-9]{32}\\z"))return;
                        string selected=value as string;
                        if(String.IsNullOrEmpty(selected) || selected.Length>QuickXMindDocument.MaximumTitleCharacters || selected.IndexOf('\0')>=0)return;
                        Clipboard.SetText(selected);
                        PostCopyResult(requestId,true);
                    }
                    catch(System.Runtime.InteropServices.ExternalException) { if(requestId!=null)PostCopyResult(requestId,false,"剪贴板暂时不可用，请重试。"); }
                    catch(ArgumentException) { }
                    catch(InvalidOperationException) { }
                };
                core.ProcessFailed += delegate { ShowFailure("阅览窗口暂时不可用，请关闭后重新打开，或在映序中打开。"); };
                web.ZoomFactorChanged += delegate { UpdateZoom(); };
                UpdateZoom();
                object document = await content;
                if (closed || pageFailed) return;
                var payload = new JavaScriptSerializer { MaxJsonLength=32*1024*1024,RecursionLimit=256 }.Serialize(xmind ? document : new {name=Path.GetFileName(path),content=(string)document,markdown=Path.GetExtension(path).Equals(".md",StringComparison.OrdinalIgnoreCase)||Path.GetExtension(path).Equals(".markdown",StringComparison.OrdinalIgnoreCase)});
                core.NavigationCompleted += (sender,e) =>
                {
                    if(closed || pageFailed)return;
                    if(!e.IsSuccess) { ShowFailure("阅览页面加载失败，请关闭后重试。"+e.WebErrorStatus);return; }
                    core.PostWebMessageAsJson(payload);
                    zoom.Enabled=true;UpdateZoom();
                    loading.Hide(); web.Focus();
                    Hub.Log("quick_reader_ready elapsed_ms="+startup.ElapsedMilliseconds);
                };
                core.NavigateToString(html);
            }
            catch(Exception error) { Hub.Log("quick_reader_error "+error.GetType().Name+": "+error.Message+" "+error.StackTrace);ShowFailure("无法快速阅览\n\n"+error.Message+"\n\n可使用右上角按钮在映序中打开。"); }
        }
    }
}

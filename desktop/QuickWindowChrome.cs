using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace YingXu.Desktop
{
    // One custom caption row replaces WS_CAPTION; WS_THICKFRAME keeps the native
    // resize/non-client machinery. An optional compact document action shares it.
    internal class QuickWindowChrome : Form
    {
        private readonly Panel caption;
        private readonly Label captionText;
        private readonly CaptionButton minimize, maximize, close;
        internal readonly Button StudioButton;
        private readonly ToolTip captionTips = new ToolTip();
        private Button documentAction;
        private bool fullScreen;
        private Rectangle savedBounds;
        private FormWindowState savedState;
        private Size savedMinimum;
        internal bool IsPlayerFullScreen { get { return fullScreen; } }
        protected Rectangle WindowBoundsBeforeFullScreen { get { return fullScreen?savedBounds:WindowState==FormWindowState.Normal?Bounds:RestoreBounds; } }
        protected FormWindowState WindowStateBeforeFullScreen { get { return fullScreen?savedState:WindowState; } }
        [DllImport("user32.dll")] private static extern bool ReleaseCapture();
        [DllImport("user32.dll")] private static extern IntPtr SendMessage(IntPtr hwnd,int msg,IntPtr wparam,IntPtr lparam);

        protected override CreateParams CreateParams
        {
            get { var value=base.CreateParams; if(!fullScreen)value.Style &= ~0x00C00000; return value; }
        }

        protected QuickWindowChrome()
        {
            AutoScaleMode=AutoScaleMode.Dpi;
            FormBorderStyle=FormBorderStyle.Sizable;
            caption=new Panel { Dock=DockStyle.Top,Height=38,BackColor=Color.FromArgb(246,247,249) };
            captionText=new Label { AutoEllipsis=true,TextAlign=ContentAlignment.MiddleLeft,ForeColor=Color.FromArgb(40,42,47) };
            StudioButton=MakeCaptionButton(CaptionGlyph.Studio,"在映序主工作台中打开当前文件");
            minimize=MakeCaptionButton(CaptionGlyph.Minimize,"最小化");maximize=MakeCaptionButton(CaptionGlyph.Maximize,"最大化 / 还原");close=MakeCaptionButton(CaptionGlyph.Close,"关闭");
            caption.Controls.AddRange(new Control[]{captionText,StudioButton,minimize,maximize,close});
            Controls.Add(caption);
            minimize.Click+=delegate { WindowState=FormWindowState.Minimized; };
            maximize.Click+=delegate { ToggleMaximize(); };
            close.Click+=delegate { Close(); };
            MouseEventHandler drag=delegate(object sender,MouseEventArgs e) {
                if(e.Button!=MouseButtons.Left || fullScreen)return;
                if(e.Clicks==2){ToggleMaximize();return;}
                ReleaseCapture();SendMessage(Handle,0x00A1,new IntPtr(2),IntPtr.Zero);
            };
            caption.MouseDown+=drag;captionText.MouseDown+=drag;
            caption.Resize+=delegate { LayoutCaption(); };
            TextChanged+=delegate { captionText.Text=Text; };
            Resize+=delegate { maximize.Glyph=WindowState==FormWindowState.Maximized?CaptionGlyph.Restore:CaptionGlyph.Maximize;maximize.Invalidate(); };
            DpiChanged+=delegate { LayoutCaption(); };
            LayoutCaption();
        }

        protected void SetCaptionEntry(bool quickVideo)
        {
            var button=(CaptionButton)StudioButton;
            button.Glyph=quickVideo?CaptionGlyph.QuickVideo:CaptionGlyph.Studio;
            button.AccessibleName=quickVideo?"快速播放当前视频":"在映序主工作台中打开当前文件";
            captionTips.SetToolTip(button,button.AccessibleName);button.Invalidate();
        }
        protected Button AddCaptionDocumentAction(string text,string description)
        {
            if(documentAction!=null)throw new InvalidOperationException("A caption document action is already present.");
            documentAction=new Button { Text=text,AccessibleName=description,AccessibleRole=AccessibleRole.PushButton,
                FlatStyle=FlatStyle.Flat,TabStop=true,UseVisualStyleBackColor=false,
                BackColor=caption.BackColor,ForeColor=captionText.ForeColor };
            documentAction.FlatAppearance.BorderSize=0;
            documentAction.FlatAppearance.MouseOverBackColor=Color.FromArgb(225,228,233);
            captionTips.SetToolTip(documentAction,description);
            documentAction.TextChanged+=delegate { LayoutCaption(); };
            documentAction.FontChanged+=delegate { LayoutCaption(); };
            caption.Controls.Add(documentAction);
            LayoutCaption();
            return documentAction;
        }
        protected void SetCaptionDocumentDescription(string description)
        {
            if(documentAction==null)return;
            documentAction.AccessibleName=description;
            captionTips.SetToolTip(documentAction,description);
        }
        private CaptionButton MakeCaptionButton(CaptionGlyph glyph,string accessible)
        {
            var button=new CaptionButton { Glyph=glyph,Text="",AccessibleName=accessible,AccessibleRole=AccessibleRole.PushButton,FlatStyle=FlatStyle.Flat,TabStop=true,UseVisualStyleBackColor=false,BackColor=Color.FromArgb(246,247,249),ForeColor=Color.FromArgb(40,42,47) };
            button.FlatAppearance.BorderSize=0;button.FlatAppearance.MouseOverBackColor=Color.FromArgb(225,228,233);
            captionTips.SetToolTip(button,accessible);
            return button;
        }
        private void LayoutCaption()
        {
            if(caption==null)return;
            int scale=Math.Max(96,DeviceDpi),h=38*scale/96,w=46*scale/96,entry=w,pad=12*scale/96;
            caption.Height=h;
            close.SetBounds(caption.Width-w,0,w,h);maximize.SetBounds(caption.Width-2*w,0,w,h);minimize.SetBounds(caption.Width-3*w,0,w,h);
            StudioButton.SetBounds(caption.Width-3*w-entry,0,entry,h);
            int titleRight=StudioButton.Left;
            if(documentAction!=null) {
                int actionWidth=Math.Max(64*scale/96,TextRenderer.MeasureText(documentAction.Text,documentAction.Font).Width+pad);
                documentAction.SetBounds(titleRight-actionWidth,0,actionWidth,h);
                titleRight=documentAction.Left;
            }
            captionText.SetBounds(pad,0,Math.Max(0,titleRight-2*pad),h);
        }
        protected void FinishCaptionLayout() { caption.SendToBack(); LayoutCaption(); }
        private void ToggleMaximize() { if(!fullScreen)WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized; }
        internal virtual void SetPlayerFullScreen(bool value)
        {
            if(fullScreen==value || IsDisposed)return;
            SuspendLayout();
            if(value)
            {
                savedState=WindowState; savedBounds=WindowState==FormWindowState.Normal?Bounds:RestoreBounds;
                var monitor=Screen.FromHandle(Handle).Bounds;
                savedMinimum=MinimumSize;MinimumSize=Size.Empty;
                fullScreen=true;WindowState=FormWindowState.Normal;caption.Hide();FormBorderStyle=FormBorderStyle.None;Bounds=monitor;
            }
            else
            {
                fullScreen=false;WindowState=FormWindowState.Normal;FormBorderStyle=FormBorderStyle.Sizable;MinimumSize=savedMinimum;caption.Show();Bounds=savedBounds;
                WindowState=savedState==FormWindowState.Maximized?FormWindowState.Maximized:FormWindowState.Normal;
            }
            ResumeLayout(true);
        }
        protected override void Dispose(bool disposing)
        {
            if(disposing)captionTips.Dispose();
            base.Dispose(disposing);
        }
        private enum CaptionGlyph { Studio, QuickVideo, Minimize, Maximize, Restore, Close }
        private sealed class CaptionButton : Button
        {
            internal CaptionGlyph Glyph;
            protected override void OnPaint(PaintEventArgs e)
            {
                base.OnPaint(e);
                var state=e.Graphics.Save();
                try {
                    e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
                    float scale=DeviceDpi/96F;
                    e.Graphics.TranslateTransform(Width/2F-10*scale,Height/2F-10*scale);
                    e.Graphics.ScaleTransform(scale,scale);
                    using(var pen=new Pen(Enabled?ForeColor:SystemColors.GrayText,1.5F))
                    using(var path=new GraphicsPath()) {
                        if(Glyph==CaptionGlyph.Minimize)path.AddLine(4,13,16,13);
                        else if(Glyph==CaptionGlyph.Close){path.AddLine(5,5,15,15);path.StartFigure();path.AddLine(15,5,5,15);}
                        else if(Glyph==CaptionGlyph.Maximize)path.AddRectangle(new Rectangle(4,4,12,12));
                        else if(Glyph==CaptionGlyph.Restore){path.AddRectangle(new Rectangle(4,7,9,9));path.StartFigure();path.AddLines(new[]{new Point(7,5),new Point(7,3),new Point(16,3),new Point(16,12),new Point(15,12)});}
                        else if(Glyph==CaptionGlyph.QuickVideo){path.AddRectangle(new Rectangle(2,3,16,14));path.StartFigure();path.AddPolygon(new[]{new Point(8,6),new Point(8,14),new Point(14,10)});}
                        else {path.AddRectangle(new Rectangle(2,3,16,14));path.StartFigure();path.AddLine(7,3,7,17);path.StartFigure();path.AddLine(7,8,18,8);}
                        e.Graphics.DrawPath(pen,path);
                    }
                } finally { e.Graphics.Restore(state); }
            }
        }
    }
}

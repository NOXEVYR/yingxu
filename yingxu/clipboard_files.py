"""Transfer files and images only on an explicit copy or paste request."""
import io
import os
import sys
from .store import UserError

MAX_IMAGE_PIXELS = 40000000
MAX_IMAGE_BYTES = 64 * 1024 * 1024
MAX_CLIPBOARD_FILES = 128
CF_HDROP = 15


def write_files(paths):
    """Publish local files in Explorer's native copy format."""
    if os.name != 'nt':
        raise UserError('当前系统不支持复制素材文件。', 501)

    import ctypes
    from ctypes import wintypes
    import struct

    # DROPFILES is 20 bytes; fWide marks the following double-NUL-terminated list.
    drop_files = struct.pack('<IiiII', 20, 0, 0, 0, 1)
    names = ('\0'.join(map(str, paths)) + '\0\0').encode('utf-16-le', errors='surrogatepass')
    user = ctypes.WinDLL('user32')
    kernel = ctypes.WinDLL('kernel32')
    user.CreateWindowExW.argtypes = [
        wintypes.DWORD, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.DWORD,
        ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
        wintypes.HWND, wintypes.HMENU, wintypes.HINSTANCE, wintypes.LPVOID,
    ]
    user.CreateWindowExW.restype = wintypes.HWND
    user.DestroyWindow.argtypes = [wintypes.HWND]
    user.OpenClipboard.argtypes = [wintypes.HWND]
    user.SetClipboardData.argtypes = [wintypes.UINT, wintypes.HANDLE]
    user.SetClipboardData.restype = wintypes.HANDLE
    user.RegisterClipboardFormatW.argtypes = [wintypes.LPCWSTR]
    user.RegisterClipboardFormatW.restype = wintypes.UINT
    kernel.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
    kernel.GlobalAlloc.restype = wintypes.HGLOBAL
    kernel.GlobalLock.argtypes = [wintypes.HGLOBAL]
    kernel.GlobalLock.restype = wintypes.LPVOID
    kernel.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
    kernel.GlobalFree.argtypes = [wintypes.HGLOBAL]
    kernel.GlobalFree.restype = wintypes.HGLOBAL

    preferred_effect = user.RegisterClipboardFormatW('Preferred DropEffect')
    # EmptyClipboard needs a real owner. Use a hidden, message-only window
    # on this thread and supply all data immediately.
    window = user.CreateWindowExW(0, 'STATIC', None, 0, 0, 0, 0, 0, wintypes.HWND(-3), None, None, None)
    if not preferred_effect or not window:
        if window:
            user.DestroyWindow(window)
        raise UserError('无法准备系统剪贴板，请重试。', 503)

    blocks = {}
    try:
        for fmt, payload in ((preferred_effect, struct.pack('<I', 1)), (CF_HDROP, drop_files + names)):
            block = kernel.GlobalAlloc(0x0002, len(payload))  # GMEM_MOVEABLE
            if not block:
                raise UserError('无法准备剪贴板文件列表，请重试。', 503)
            blocks[fmt] = block
            pointer = kernel.GlobalLock(block)
            if not pointer:
                raise UserError('无法准备剪贴板文件列表，请重试。', 503)
            try:
                ctypes.memmove(pointer, payload, len(payload))
            finally:
                kernel.GlobalUnlock(block)

        if not user.OpenClipboard(window):
            raise UserError('剪贴板正被占用，请稍后再复制。', 409)
        try:
            if not user.EmptyClipboard():
                raise UserError('无法打开剪贴板进行写入，请重试。', 503)
            for fmt, block in list(blocks.items()):
                if not user.SetClipboardData(fmt, block):
                    user.EmptyClipboard()
                    raise UserError('文件未能写入剪贴板，请重试。', 503)
                del blocks[fmt]  # Windows owns the published memory.
        finally:
            user.CloseClipboard()
    finally:
        for block in blocks.values():
            kernel.GlobalFree(block)
        user.DestroyWindow(window)


class _BoundedPNG(io.BytesIO):
    def write(self, value):
        if self.tell() + len(value) > MAX_IMAGE_BYTES:
            raise UserError('剪贴板图片最大支持 64 MiB。', 413)
        return super().write(value)


def _mac_image_bytes():
    from AppKit import NSPasteboard
    board = NSPasteboard.generalPasteboard()
    # Do not request string/HTML/URL representations: they are not image files.
    for kind in ('public.png', 'public.tiff'):
        value = board.dataForType_(kind)
        if value is not None:
            if value.length() > MAX_IMAGE_BYTES:
                raise UserError('剪贴板图片最大支持 64 MiB。', 413)
            return bytes(value)
    return None


def read_image_png():
    """Return a bounded PNG, or None; never interpret text as a file or URL."""
    try:
        from PIL import Image, ImageGrab
    except ImportError as error:
        raise UserError('当前运行环境缺少图片支持，请使用完整安装包或先保存图片再导入。') from error
    bitmap = None
    try:
        if sys.platform == 'darwin':
            payload = _mac_image_bytes()
            if payload is None:
                return None
            bitmap = Image.open(io.BytesIO(payload))
        elif os.name == 'nt':
            bitmap = ImageGrab.grabclipboard()
            if isinstance(bitmap, list):
                raise UserError('剪贴板内容已改变，请重新粘贴。', 409)
        else:
            raise UserError('当前系统不支持图片剪贴板，请先保存图片再导入。')
        if bitmap is None:
            return None
        if not isinstance(bitmap, Image.Image):
            raise UserError('剪贴板图片无法读取，请重新复制图片。')
        width, height = bitmap.size
        if width <= 0 or height <= 0 or width * height > MAX_IMAGE_PIXELS:
            raise UserError('剪贴板图片最大支持 4000 万像素。', 413)
        mode = 'RGBA' if 'A' in bitmap.getbands() or 'transparency' in bitmap.info else 'RGB'
        with bitmap.convert(mode) as converted, _BoundedPNG() as output:
            converted.save(output, format='PNG')
            return output.getvalue()
    except UserError:
        raise
    except Image.DecompressionBombError as error:
        raise UserError('剪贴板图片像素过大，请缩小图片后再粘贴。', 413) from error
    except (OSError, ValueError, RuntimeError) as error:
        raise UserError('剪贴板图片暂时无法读取，请重新复制图片后再粘贴。', 409) from error
    finally:
        if isinstance(bitmap, Image.Image):
            bitmap.close()


def read_files():
    if os.name == 'nt':
        import ctypes
        from ctypes import wintypes
        user = ctypes.WinDLL('user32', use_last_error=True)
        shell = ctypes.WinDLL('shell32', use_last_error=True)
        user.OpenClipboard.argtypes = [wintypes.HWND]
        user.OpenClipboard.restype = wintypes.BOOL
        user.GetClipboardData.argtypes = [wintypes.UINT]
        user.GetClipboardData.restype = wintypes.HANDLE
        user.CloseClipboard.argtypes = []
        shell.DragQueryFileW.argtypes = [wintypes.HANDLE, wintypes.UINT, wintypes.LPWSTR, wintypes.UINT]
        shell.DragQueryFileW.restype = wintypes.UINT
        if not user.OpenClipboard(None):
            raise UserError('剪贴板正被占用，请稍后再粘贴。', 409)
        try:
            handle = user.GetClipboardData(CF_HDROP)  # Never interpret text as paths.
            count = shell.DragQueryFileW(handle, 0xffffffff, None, 0) if handle else 0
            if count > MAX_CLIPBOARD_FILES:raise UserError('一次最多粘贴 128 个文件。')
            result = []
            for index in range(count):
                length = shell.DragQueryFileW(handle, index, None, 0)
                value = ctypes.create_unicode_buffer(length + 1)
                shell.DragQueryFileW(handle, index, value, length + 1)
                result.append(value.value)
            return result
        finally:
            user.CloseClipboard()
    if sys.platform == 'darwin':
        from AppKit import NSPasteboard, NSPasteboardURLReadingFileURLsOnlyKey
        from Foundation import NSURL
        values = NSPasteboard.generalPasteboard().readObjectsForClasses_options_(
            [NSURL], {NSPasteboardURLReadingFileURLsOnlyKey: True}) or []
        if len(values) > MAX_CLIPBOARD_FILES:raise UserError('一次最多粘贴 128 个文件。')
        return [str(value.path()) for value in values if value.isFileURL()]
    raise UserError('当前系统不支持文件剪贴板，请使用导入或拖放。')

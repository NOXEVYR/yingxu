"""Linux exclusive rename; fail closed when libc/kernel/filesystem lack support."""
import ctypes
import errno
import os
import sys


def rename_exclusive(source, target):
    # Linux man-pages rename(2): RENAME_NOREPLACE must be supported by the FS.
    # Never fall back to POSIX rename(), which can replace an existing file.
    if not sys.platform.startswith('linux'):
        raise OSError(errno.ENOTSUP, 'Linux exclusive rename is unavailable')
    library = ctypes.CDLL(None, use_errno=True)
    rename = getattr(library, 'renameat2', None)
    if rename is None:
        raise OSError(errno.ENOTSUP, 'libc renameat2 is unavailable')
    rename.argtypes = (ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint)
    rename.restype = ctypes.c_int
    if rename(-100, os.fsencode(source), -100, os.fsencode(target), 1) != 0:
        code = ctypes.get_errno()
        raise OSError(code, os.strerror(code), os.fspath(source), None, os.fspath(target))

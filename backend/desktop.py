"""只在 Windows 本机使用。由当前 Windows 用户保护启动凭证和初始账号单。"""
import ctypes as ct
from ctypes import wintypes
from pathlib import Path
import sys


class Blob(ct.Structure):
    _fields_ = [('length',wintypes.DWORD), ('pointer',ct.c_void_p)]


def protect(data, *, decrypt=False):
    buf = ct.create_string_buffer(data)
    src = Blob(len(data),ct.cast(buf,ct.c_void_p))
    dst = Blob()
    api = ct.WinDLL('crypt32', use_last_error=True)
    convert = api.CryptUnprotectData if decrypt else api.CryptProtectData
    if not convert(ct.byref(src),None,None,None,None,1,ct.byref(dst)):
        raise ct.WinError(ct.get_last_error())
    try:
        return ct.string_at(dst.pointer,dst.length)
    finally:
        ct.memset(dst.pointer,0,dst.length)
        ct.windll.kernel32.LocalFree(ct.c_void_p(dst.pointer))


def read_key(path):
    return protect(path.read_bytes(),decrypt=True).decode('ascii')


if __name__ == '__main__':
    try:
        print(protect(Path(sys.argv[1]).read_bytes(),decrypt=True).decode('utf8'))
    except OSError:
        print('无法读取初始账号单，请使用初始化时的 Windows 用户和原始文件。')
        sys.exit(1)

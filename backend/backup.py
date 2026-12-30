"""一致性快照、完整性检查与非覆盖式恢复。只使用 Python 标准库。"""
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
import argparse
import os
import sqlite3
import tempfile
import re


def open_source(source):
    if not source.is_file() or not source.stat().st_size:
        raise ValueError('找不到非空数据库')
    return sqlite3.connect(source.resolve().as_uri()+'?mode=ro',uri=True,timeout=8)


def check(path):
    with closing(open_source(path)) as db:
        if db.execute('PRAGMA integrity_check').fetchall()!=[('ok',)]:
            raise ValueError('完整性检查失败')
        if db.execute('PRAGMA foreign_key_check').fetchone():
            raise ValueError('存在无效引用')
        count,qty = db.execute('SELECT count(*),sum(qty) FROM slots').fetchone()
        if count!=192 or db.execute('SELECT count(*) FROM warehouse WHERE id=1').fetchone()[0]!=1:
            raise ValueError('仓库信息不完整')
        tasks,active = db.execute('SELECT count(*),count(*)-count(finished_ms) FROM tasks').fetchone()
        if active>1:
            raise ValueError('活动任务数异常')
        return dict(slots=count,qty=qty,tasks=tasks,active=active)


def snapshot(source,target):
    """只发布已校验的完整文件。目标或日志已存在时拒绝覆盖。"""
    if any(Path(str(target)+ext).exists() for ext in ('','-wal','-shm','-journal')):
        raise FileExistsError('目标位置已有数据库或日志文件，请选择新文件名')
    target.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as folder:
        tmp=Path(folder)/'stage.db'
        with closing(open_source(source)) as origin,closing(sqlite3.connect(tmp)) as result:
            origin.backup(result,pages=256,sleep=.05)
            result.execute('PRAGMA journal_mode=DELETE')
        check(tmp)
        os.chmod(tmp,0o600)
        # 临时目录在目标同一卷。Windows 的 rename 拒绝覆盖，且无需硬链接权限。
        if os.name == 'nt':
            os.rename(tmp,target)
        else:
            os.link(tmp,target)
    return target


def rotate(source,directory,keep=14):
    if type(keep) is not int or keep<1:
        raise ValueError('至少保留一份备份')
    directory=directory.resolve()
    if directory==source.resolve().parent:
        raise ValueError('请使用单独的备份目录')
    mark=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    out=snapshot(source,directory/f'wv-auto-{mark}.sqlite3')
    versions=sorted((p for p in directory.iterdir() if p.is_file() and not p.is_symlink()
                    and re.fullmatch(r'wv-auto-\d{8}T\d{12}Z\.sqlite3',p.name)),reverse=True)
    for p in [v for v in versions if v!=out][keep-1:]:
        p.unlink()
    return out


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['save','check','restore'])
    parser.add_argument('source',type=Path)
    parser.add_argument('destination',type=Path,nargs='?')
    parser.add_argument('--keep',type=int,default=14)
    args=parser.parse_args()
    if args.action!='check' and not args.destination:
        parser.error('请提供备份目录或恢复目标文件')
    try:
        if args.action=='save':
            print(rotate(args.source,args.destination,args.keep))
        elif args.action=='restore':
            print(snapshot(args.source,args.destination))
        else:
            print(check(args.source))
    except (OSError,sqlite3.Error,ValueError) as e:
        parser.exit(1,str(e)+'\n')

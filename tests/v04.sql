-- 首次运行建表。后续启动只读取现有数据，不会重置仓库。
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS warehouse (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    version INTEGER NOT NULL CHECK(version >= 0),
    next_number INTEGER NOT NULL CHECK(next_number >= 18)
);

CREATE TABLE IF NOT EXISTS slots (
    id TEXT PRIMARY KEY,
    zone TEXT NOT NULL CHECK(zone IN ('A','B','C','D')),
    col INTEGER NOT NULL CHECK(col BETWEEN 1 AND 12),
    level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 4),
    name TEXT NOT NULL,
    qty INTEGER NOT NULL CHECK(qty BETWEEN 0 AND 9999),
    CHECK((qty = 0 AND name = '') OR (qty > 0 AND length(name) BETWEEN 1 AND 24)),
    UNIQUE(zone,col,level)
);

-- 一笔任务只能有一个完成时间。未完成任务会持久化最近一次控制时的计时基准。
CREATE TABLE IF NOT EXISTS tasks (
    number INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL CHECK(type IN ('入库','出库')),
    slot TEXT NOT NULL REFERENCES slots(id),
    name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 24),
    qty INTEGER NOT NULL CHECK(qty BETWEEN 1 AND 9999),
    forklift TEXT NOT NULL DEFAULT 'FL-02',
    started_ms INTEGER NOT NULL,
    anchor_ms INTEGER NOT NULL,
    elapsed_ms INTEGER NOT NULL DEFAULT 0 CHECK(elapsed_ms BETWEEN 0 AND 14000),
    speed INTEGER NOT NULL DEFAULT 1 CHECK(speed IN (1,2)),
    paused INTEGER NOT NULL DEFAULT 0 CHECK(paused IN (0,1)),
    finished_ms INTEGER
);

CREATE UNIQUE INDEX IF NOT EXISTS one_active_task
    ON tasks(forklift) WHERE finished_ms IS NULL;
CREATE INDEX IF NOT EXISTS tasks_by_slot ON tasks(slot,number DESC);


CREATE TABLE IF NOT EXISTS module (
    version TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    uses TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS history (
    name TEXT NOT NULL,
    version TEXT NOT NULL REFERENCES module,
    seq INTEGER PRIMARY KEY,
    UNIQUE(name, version)
);
CREATE INDEX IF NOT EXISTS newest ON history(name, seq DESC);
CREATE TABLE IF NOT EXISTS place (
    at TEXT PRIMARY KEY,
    element TEXT NOT NULL,
    pin TEXT,
    props TEXT NOT NULL
);
CREATE VIEW IF NOT EXISTS resolved AS
SELECT p.at, p.element, m.version, p.pin, p.props, m.uses
FROM place p JOIN module m ON m.version = coalesce(p.pin, (
    SELECT version FROM history WHERE name = p.element ORDER BY seq DESC LIMIT 1
));
CREATE TABLE IF NOT EXISTS comment (
    place TEXT NOT NULL,
    element TEXT NOT NULL,
    key TEXT NOT NULL,
    text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS authored (
    version TEXT PRIMARY KEY REFERENCES module,
    source TEXT NOT NULL
);

-- FR.AK.07 - MASTER (item baku, dikelola Admin; sama untuk semua pengajuan)
CREATE TABLE IF NOT EXISTS reasonable_adjustments (
    id             varchar(32) PRIMARY KEY,
    code           varchar(50) NOT NULL,     -- mis. 'keterbatasan_bahasa'
    characteristic text        NOT NULL,     -- teks baris Bagian A
    sort_order     smallint    NOT NULL DEFAULT 0,
    is_active      boolean     NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_reasonable_adjustments_code UNIQUE (code)
);

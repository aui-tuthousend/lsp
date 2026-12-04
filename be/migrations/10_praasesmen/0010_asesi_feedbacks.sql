-- Master komponen baku umpan balik Asesi (10 item tetap, sama untuk semua pengajuan).
CREATE TABLE IF NOT EXISTS asesi_feedbacks (
    id         varchar(32) PRIMARY KEY,
    code       varchar(50) NOT NULL,     -- mis. 'penjelasan_proses'
    component  text        NOT NULL,     -- teks komponen umpan balik
    sort_order smallint    NOT NULL DEFAULT 0,
    is_active  boolean     NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_asesi_feedbacks_code UNIQUE (code)
);

-- Rubrik penilaian teknik per seri latihan tongkat.
-- Dikelola Admin; status_pengesahan draf -> disahkan membuka gerbang skor.
-- Hanya rubrik "disahkan" yang boleh menghasilkan skor teknik (aturan Alumada).
CREATE TABLE IF NOT EXISTS remote_assessment_rubrics (
    id                varchar(32)  PRIMARY KEY,
    series_code       varchar(30)  NOT NULL,            -- mis. 'seri1'..'seri4'
    movement_label    varchar(30)  NOT NULL,            -- mis. 's1_g1'..'s1_g4'
    title             text         NOT NULL,
    description       text,
    -- Indikator sebagai array JSONB: [{"criterion": "...", "weight": 0.25}]
    indicators        jsonb        NOT NULL DEFAULT '[]'::jsonb,
    -- Status: draf -> disahkan. Hanya disahkan yang membuka skor.
    status_pengesahan varchar(20)  NOT NULL DEFAULT 'draf',
    disahkan_by       varchar(32),                      -- FK users (admin)
    disahkan_at       timestamptz,
    sort_order        smallint     NOT NULL DEFAULT 0,
    is_active         boolean      NOT NULL DEFAULT true,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now(),

    CONSTRAINT fk_remote_rubrics_disahkan_by FOREIGN KEY (disahkan_by)
        REFERENCES users (id) ON DELETE SET NULL,
    CONSTRAINT uq_remote_rubrics_series_movement UNIQUE (series_code, movement_label),
    CONSTRAINT ck_remote_rubrics_status CHECK (status_pengesahan IN ('draf', 'disahkan'))
);

DROP TRIGGER IF EXISTS trg_remote_assessment_rubrics_updated_at ON remote_assessment_rubrics;
CREATE TRIGGER trg_remote_assessment_rubrics_updated_at
BEFORE UPDATE ON remote_assessment_rubrics
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS idx_remote_rubrics_series ON remote_assessment_rubrics (series_code, sort_order);

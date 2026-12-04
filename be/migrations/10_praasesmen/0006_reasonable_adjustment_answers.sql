-- FR.AK.07 - JAWABAN (per pengajuan; menunjuk ke master)
CREATE TABLE IF NOT EXISTS reasonable_adjustment_answers (
    id                                    varchar(32) PRIMARY KEY,
    reasonable_adjustments_application_id varchar(32) NOT NULL,   -- form FR.AK.07 pengajuan
    reasonable_adjustment_id              varchar(32) NOT NULL,   -- master reasonable_adjustments
    is_required                           boolean,             -- kolom "Diperlukan penyesuaian? Ya/Tidak"; NULL = belum diisi
    description                           text,
    created_at                            timestamptz NOT NULL DEFAULT now(),
    updated_at                            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_reasonable_adjustment_answers UNIQUE (reasonable_adjustments_application_id, reasonable_adjustment_id),
    CONSTRAINT fk_reasonable_adjustment_answers_application FOREIGN KEY (reasonable_adjustments_application_id)
        REFERENCES reasonable_adjustments_application (id) ON DELETE CASCADE,
    CONSTRAINT fk_reasonable_adjustment_answers_adjustment FOREIGN KEY (reasonable_adjustment_id)
        REFERENCES reasonable_adjustments (id) ON DELETE RESTRICT
);

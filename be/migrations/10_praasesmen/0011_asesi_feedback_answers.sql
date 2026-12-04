-- Jawaban umpan balik per pengajuan (per komponen: Ya/Tidak + catatan).
CREATE TABLE IF NOT EXISTS asesi_feedback_answers (
    id                             varchar(32) PRIMARY KEY,
    asesi_feedbacks_application_id varchar(32) NOT NULL,   -- form umpan balik pengajuan
    asesi_feedback_id              varchar(32) NOT NULL,   -- master asesi_feedbacks
    result                         boolean,             -- Ya/Tidak; NULL = belum diisi
    note                           text,                -- Catatan/Komentar Asesi per komponen
    created_at                     timestamptz NOT NULL DEFAULT now(),
    updated_at                     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_asesi_feedback_answers UNIQUE (asesi_feedbacks_application_id, asesi_feedback_id),
    CONSTRAINT fk_asesi_feedback_answers_application FOREIGN KEY (asesi_feedbacks_application_id)
        REFERENCES asesi_feedbacks_application (id) ON DELETE CASCADE,
    CONSTRAINT fk_asesi_feedback_answers_feedback FOREIGN KEY (asesi_feedback_id)
        REFERENCES asesi_feedbacks (id) ON DELETE RESTRICT
);

-- Opsi yang dicentang untuk tiap jawaban Bagian A (multi-pilih).
CREATE TABLE IF NOT EXISTS reasonable_adjustment_answer_options (
    id                              varchar(32) PRIMARY KEY,
    reasonable_adjustment_answer_id varchar(32) NOT NULL,
    reasonable_adjustment_option_id varchar(32) NOT NULL,
    created_at                      timestamptz NOT NULL DEFAULT now(),
    updated_at                      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_reasonable_adjustment_answer_options UNIQUE (reasonable_adjustment_answer_id, reasonable_adjustment_option_id),
    CONSTRAINT fk_reasonable_adjustment_answer_options_answer FOREIGN KEY (reasonable_adjustment_answer_id)
        REFERENCES reasonable_adjustment_answers (id) ON DELETE CASCADE,
    CONSTRAINT fk_reasonable_adjustment_answer_options_option FOREIGN KEY (reasonable_adjustment_option_id)
        REFERENCES reasonable_adjustment_options (id) ON DELETE RESTRICT
);

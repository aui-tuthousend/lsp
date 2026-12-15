-- Pemetaan default unit kompetensi -> metode asesmen (dikonfigurasi Admin LSP).
-- Dipakai generator FR.MAPA.01: metode(U) = selected ∩ allowed(U), di mana
-- `selected` berasal dari potensi asesi (FR.AK.07) ∪ bukti (FR.AK.01) dan
-- `allowed(U)` adalah baris pada tabel ini.
CREATE TABLE IF NOT EXISTS competency_unit_assessment_methods (
    competency_unit_id   varchar(32) NOT NULL,
    assessment_method_id varchar(32) NOT NULL,
    sort_order           smallint    NOT NULL DEFAULT 0,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_competency_unit_assessment_methods PRIMARY KEY (competency_unit_id, assessment_method_id),
    CONSTRAINT fk_cuam_unit FOREIGN KEY (competency_unit_id)
        REFERENCES competency_units (id) ON DELETE CASCADE,
    CONSTRAINT fk_cuam_method FOREIGN KEY (assessment_method_id)
        REFERENCES assessment_methods (id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_cuam_method ON competency_unit_assessment_methods (assessment_method_id);

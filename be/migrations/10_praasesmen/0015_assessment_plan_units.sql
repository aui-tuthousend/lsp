-- Detail per Unit Kompetensi (FR.MAPA.01): satu unit boleh punya banyak
-- pasangan (metode asesmen + instrumen + bukti pendukung).
CREATE TABLE IF NOT EXISTS assessment_plan_units (
    id                   varchar(32) PRIMARY KEY,
    assessment_plan_id   varchar(32) NOT NULL,
    competency_unit_id   varchar(32) NOT NULL,
    assessment_method_id varchar(32) NOT NULL,  -- FK master metode asesmen
    instrument_id        varchar(32),           -- FK master instrumen (IA.01..IA.11)
    evidence             text,                  -- bukti pendukung yang disiapkan
    sort_order           smallint    NOT NULL DEFAULT 0,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_assessment_plan_units_plan FOREIGN KEY (assessment_plan_id) REFERENCES assessment_plans (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_plan_units_unit FOREIGN KEY (competency_unit_id) REFERENCES competency_units (id) ON DELETE RESTRICT,
    CONSTRAINT fk_assessment_plan_units_method FOREIGN KEY (assessment_method_id) REFERENCES assessment_methods (id) ON DELETE RESTRICT,
    CONSTRAINT fk_assessment_plan_units_instrument FOREIGN KEY (instrument_id) REFERENCES instruments_assessment (id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_assessment_plan_units_unit ON assessment_plan_units (competency_unit_id);
CREATE INDEX IF NOT EXISTS idx_assessment_plan_units_method ON assessment_plan_units (assessment_method_id);

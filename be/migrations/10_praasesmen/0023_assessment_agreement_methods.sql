-- FR.AK.01: bukti/metode yang disetujui (M:N persetujuan <-> metode asesmen).
CREATE TABLE IF NOT EXISTS assessment_agreement_methods (
    agreement_id         varchar(32) NOT NULL,
    assessment_method_id varchar(32) NOT NULL,
    sort_order           smallint    NOT NULL DEFAULT 0,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pk_assessment_agreement_methods PRIMARY KEY (agreement_id, assessment_method_id),
    CONSTRAINT fk_aam_agreement FOREIGN KEY (agreement_id)
        REFERENCES assessment_agreements (id) ON DELETE CASCADE,
    CONSTRAINT fk_aam_method FOREIGN KEY (assessment_method_id)
        REFERENCES assessment_methods (id) ON DELETE CASCADE
);

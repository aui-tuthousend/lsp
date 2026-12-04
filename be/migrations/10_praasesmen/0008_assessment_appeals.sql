-- Banding Asesmen FR.AK.04
CREATE TABLE IF NOT EXISTS assessment_appeals (
    id                    varchar(32)      PRIMARY KEY,
    application_id        varchar(32)      NOT NULL,
    code                  varchar(50)      NOT NULL,
    process_explained     boolean,
    discussed_with_asesor boolean,
    involves_third_party  boolean,
    appeal_reason         text,
    submitted_at          timestamptz,
    is_accepted           boolean,                      -- keputusan admin (true=ACCEPTED, false=REJECTED)
    admin_note            text,
    processed_by          varchar(32),
    processed_at          timestamptz,
    created_at            timestamptz      NOT NULL DEFAULT now(),
    updated_at            timestamptz      NOT NULL DEFAULT now(),
    CONSTRAINT uq_assessment_appeals_application UNIQUE (application_id),
    CONSTRAINT uq_assessment_appeals_code        UNIQUE (code),
    CONSTRAINT fk_assessment_appeals_application FOREIGN KEY (application_id)
        REFERENCES certification_applications (id) ON DELETE CASCADE,
    CONSTRAINT fk_assessment_appeals_processor FOREIGN KEY (processed_by) REFERENCES users (id) ON DELETE SET NULL
);

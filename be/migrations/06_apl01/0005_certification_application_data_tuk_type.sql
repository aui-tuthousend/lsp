-- Jenis TUK (mandiri/sewaktu/tempat kerja) dipilih asesi pada APL-01 step 2
-- (Data Sertifikasi). Opsional: boleh kosong sebelum asesi memilih.
ALTER TABLE certification_application_data
    ADD COLUMN IF NOT EXISTS tuk_type_id varchar(32);

ALTER TABLE certification_application_data
    DROP CONSTRAINT IF EXISTS fk_certification_application_data_tuk_type;
ALTER TABLE certification_application_data
    ADD CONSTRAINT fk_certification_application_data_tuk_type FOREIGN KEY (tuk_type_id)
        REFERENCES tuk_types (id) ON DELETE RESTRICT;

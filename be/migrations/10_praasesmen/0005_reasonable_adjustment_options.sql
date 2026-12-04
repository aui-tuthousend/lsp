-- Opsi checkbox baku untuk tiap baris Bagian A.
CREATE TABLE IF NOT EXISTS reasonable_adjustment_options (
    id                       varchar(32) PRIMARY KEY,
    reasonable_adjustment_id varchar(32) NOT NULL,   -- master reasonable_adjustments
    option                   text        NOT NULL,   -- mis. "Menggunakan ceklis observasi/demonstrasi"
    sort_order               smallint    NOT NULL DEFAULT 0,
    is_active                boolean     NOT NULL DEFAULT true,
    created_at               timestamptz NOT NULL DEFAULT now(),
    updated_at               timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT fk_reasonable_adjustment_options_adjustment FOREIGN KEY (reasonable_adjustment_id)
        REFERENCES reasonable_adjustments (id) ON DELETE CASCADE
);

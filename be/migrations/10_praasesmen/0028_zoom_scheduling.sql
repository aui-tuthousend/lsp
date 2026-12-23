-- Penjadwalan Zoom pra-asesmen dipindah ke Admin LSP dan disimpan sebagai
-- sumber tunggal di pre_assessments. Asesor tidak lagi mengisi zoom saat
-- meninjau APL-02.
ALTER TABLE pre_assessments
    ADD COLUMN IF NOT EXISTS zoom_time varchar(5);  -- jam pertemuan 'HH:MM'

-- Sumber tunggal: hapus duplikasi zoom di assessment_agreements. FR.AK.01 kini
-- hanya menampilkan zoom dari pre_assessments (read-only).
ALTER TABLE assessment_agreements DROP COLUMN IF EXISTS zoom_link;
ALTER TABLE assessment_agreements DROP COLUMN IF EXISTS zoom_date;
ALTER TABLE assessment_agreements DROP COLUMN IF EXISTS zoom_time;

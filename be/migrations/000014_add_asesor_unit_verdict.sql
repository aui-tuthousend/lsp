-- Penilaian asesor per unit kompetensi pada asesmen mandiri (APL-02):
-- apakah jawaban mandiri asesi SESUAI dengan dokumen/bukti yang dicantumkan.
-- NULL = belum dinilai asesor.
ALTER TABLE independent_assessment_units
    ADD COLUMN asesor_is_verified boolean;

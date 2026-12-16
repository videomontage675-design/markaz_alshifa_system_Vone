-- أرقام الآيات في الحفظ والمراجعة (ADR-0008). اختيارية: null = السورة دون آيات، كما في كل سجل سابق.
-- لا يُمسّ أي سجل. وعدد آيات كل سورة يتحقق منه الخادم بحزمة القواعد؛ والقيد هنا خط الدفاع الأخير.
alter table weekly_records
  add column hifz_from_ayah   smallint,
  add column hifz_to_ayah     smallint,
  add column review_from_ayah smallint,
  add column review_to_ayah   smallint,
  add constraint weekly_records_hifz_ayah check (
    (hifz_from_ayah is null and hifz_to_ayah is null) or
    (hifz_from_ayah is not null and hifz_to_ayah is not null and hifz_unit = 'surah' and hifz_from = hifz_to and
     hifz_from_ayah >= 1 and hifz_from_ayah <= hifz_to_ayah and hifz_to_ayah <= 286)),
  add constraint weekly_records_review_ayah check (
    (review_from_ayah is null and review_to_ayah is null) or
    (review_from_ayah is not null and review_to_ayah is not null and review_unit is not null and review_unit = 'surah' and review_from = review_to and
     review_from_ayah >= 1 and review_from_ayah <= review_to_ayah and review_to_ayah <= 286));

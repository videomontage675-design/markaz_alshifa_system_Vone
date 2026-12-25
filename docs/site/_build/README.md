# أدوات بناء موقع التوثيق

صفحات الموقع HTML ثابتة تُفتح دون خادم. هذه السكربتات تولّدها حتى يبقى القالب والشريط الجانبي واحداً في كل الصفحات وباللغتين.

| الملف | ما يبنيه |
|---|---|
| `site_kit.py` | المشترك: القالب، والشريط الجانبي، والمخططات (`flow`)، والجداول، والتنقل. فيه `WRITTEN`: الفصول المكتوبة |
| `build_phases.py` | الخط الزمني ولوحات المراحل في `index.html` و`en/index.html`، ولا يمس بقية الرئيسية |
| `build_ch1.py` | الفصل الأول: `01-discovery.html` بالعربية والإنجليزية |
| `build_ch2.py` | الفصل الثاني: `02-requirements.html` بالعربية والإنجليزية |
| `build_ch3.py` | الفصل الثالث: `03-design.html` بالعربية والإنجليزية |
| `build_ch4.py` | الفصل الرابع: `04-implementation.html` بالعربية والإنجليزية |
| `build_ch5.py` | الفصل الخامس: `05-testing.html` بالعربية والإنجليزية |
| `build_ch6.py` | الفصل السادس: `06-operations.html` بالعربية والإنجليزية |
| `build_ch7.py` | الفصل السابع: `07-status.html` بالعربية والإنجليزية |
| `build_appx.py` | الملاحق: `08-appendices.html` بالعربية والإنجليزية. يقرأ صفحات الفصول المبنية لفهرس المخططات، فيُشغَّل بعدها |

## التشغيل

```
python docs/site/_build/build_phases.py
python docs/site/_build/build_ch1.py
python docs/site/_build/build_ch2.py
python docs/site/_build/build_ch3.py
python docs/site/_build/build_ch4.py
python docs/site/_build/build_ch5.py
python docs/site/_build/build_ch6.py
python docs/site/_build/build_ch7.py
python docs/site/_build/build_appx.py
```

على Windows أضف `PYTHONIOENCODING=utf-8` إن ظهر خطأ ترميز في الطرفية.

## فصل جديد

1. أضف الفصل إلى `WRITTEN` في `site_kit.py`.
2. انسخ `build_ch2.py` باسم الفصل، واكتب النص العربي والإنجليزي.
3. شغّل كل سكربتات الفصول حتى يتحدث الشريط الجانبي والتنقل في كل الصفحات، وأضف الفصل إلى `CHAPTERS` في `build_phases.py`.

## مزالق الاتجاه في العربية

- ضع `#36` والأسماء اللاتينية وأرقام المخططات داخل `<bdi>`.
- نطاق التاريخ («13 – 14 ديسمبر») والمعرّف القصير («ASR-14») لا يُكسر سطرهما، والجدول يفعل ذلك تلقائياً.

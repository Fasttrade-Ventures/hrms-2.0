-- Refresh bundled award packs with public holiday minima and 1 July 2026 allowances.

update public.award_packs as pack
set checksum = 'f881d724fc3414f785bbb87f5366ecbffa2b7176e939cb5db837bc56292d318a',
    payload = '{
  "id": "MA000002",
  "name": "Clerks—Private Sector Award 2020 [MA000002]",
  "sourceUrl": "https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799283.pdf",
  "clauseSourceUrl": "https://www.fwc.gov.au/documents/modern_awards/pdf/ma000002.pdf",
  "effectiveFrom": "2026-07-01",
  "ordinaryHoursPerWeek": 38,
  "classifications": [
    {
      "code": "L1Y1",
      "name": "Level 1—Year 1",
      "hourlyRate": 26.97
    },
    {
      "code": "L1Y2",
      "name": "Level 1—Year 2",
      "hourlyRate": 28.24
    },
    {
      "code": "L1Y3",
      "name": "Level 1—Year 3",
      "hourlyRate": 29.11
    },
    {
      "code": "L2Y1",
      "name": "Level 2—Year 1",
      "hourlyRate": 29.45
    },
    {
      "code": "L2Y2",
      "name": "Level 2—Year 2",
      "hourlyRate": 30
    },
    {
      "code": "L3",
      "name": "Level 3",
      "hourlyRate": 31.11
    },
    {
      "code": "CC_PCCS",
      "name": "Call centre principal customer contact specialist",
      "hourlyRate": 31.33
    },
    {
      "code": "L4",
      "name": "Level 4",
      "hourlyRate": 32.67
    },
    {
      "code": "L5",
      "name": "Level 5",
      "hourlyRate": 33.99
    },
    {
      "code": "CC_TA",
      "name": "Call centre technical associate",
      "hourlyRate": 37.24
    }
  ],
  "casualLoadingRate": 0.25,
  "casualLoadingAppliesTo": "ordinary_only",
  "casualOvertimeIncludesLoading": true,
  "annualLeaveLoading": 0.175,
  "overtime": [
    {
      "afterHours": 0,
      "multiplier": 1.5
    },
    {
      "afterHours": 2,
      "multiplier": 2
    }
  ],
  "overtimeOnDay": {
    "sunday": 2,
    "publicHoliday": 2.5
  },
  "penalties": [
    {
      "code": "saturday_penalty",
      "multiplier": 1.25
    },
    {
      "code": "sunday_penalty",
      "multiplier": 2
    },
    {
      "code": "public_holiday_penalty",
      "multiplier": 2.5
    }
  ],
  "allowances": [
    {
      "code": "first_aid",
      "name": "First aid allowance",
      "amount": 16.79,
      "ordinaryTime": true,
      "taxable": true
    },
    {
      "code": "laundry_ft",
      "name": "Laundry allowance",
      "amount": 3.64,
      "ordinaryTime": false,
      "taxable": true
    },
    {
      "code": "meal_ot",
      "name": "Meal allowance",
      "amount": 20.75,
      "ordinaryTime": false,
      "taxable": true
    }
  ],
  "minimumEngagementHours": 3,
  "publicHolidayMinimumHours": 4,
  "checksum": "dde5fa813dd9ea59fb47ba3d418cea055c938ee8eaf6264246cf9e5e5aada2a1"
}'::jsonb
where pack.checksum = 'bf77236e19acce734c000a5b0912250dd7bd504187de7e741ab180734bfe406f'
  and not exists (
    select 1 from public.award_packs as current
    where current.organization_id = pack.organization_id
      and current.checksum = 'f881d724fc3414f785bbb87f5366ecbffa2b7176e939cb5db837bc56292d318a'
  );

update public.award_packs as pack
set checksum = '3165766712fdc8900e5f2f7040bd23088e793342633eed881d4274af46c0640b',
    payload = '{
  "id": "MA000004",
  "name": "General Retail Industry Award 2020 [MA000004]",
  "sourceUrl": "https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799285.pdf",
  "clauseSourceUrl": "https://www.fwc.gov.au/documents/modern_awards/pdf/ma000004.pdf",
  "effectiveFrom": "2026-07-01",
  "ordinaryHoursPerWeek": 38,
  "classifications": [
    {
      "code": "RE1",
      "name": "Retail Employee Level 1",
      "hourlyRate": 27.81
    },
    {
      "code": "RE2",
      "name": "Retail Employee Level 2",
      "hourlyRate": 28.45
    },
    {
      "code": "RE3",
      "name": "Retail Employee Level 3",
      "hourlyRate": 28.89
    },
    {
      "code": "RE4",
      "name": "Retail Employee Level 4",
      "hourlyRate": 29.45
    },
    {
      "code": "RE5",
      "name": "Retail Employee Level 5",
      "hourlyRate": 30.66
    },
    {
      "code": "RE6",
      "name": "Retail Employee Level 6",
      "hourlyRate": 31.11
    },
    {
      "code": "RE7",
      "name": "Retail Employee Level 7",
      "hourlyRate": 32.67
    },
    {
      "code": "RE8",
      "name": "Retail Employee Level 8",
      "hourlyRate": 33.99
    }
  ],
  "casualLoadingRate": 0.25,
  "casualLoadingAppliesTo": "ordinary_only",
  "casualOvertimeIncludesLoading": true,
  "annualLeaveLoading": 0.175,
  "overtime": [
    {
      "afterHours": 0,
      "multiplier": 1.5
    },
    {
      "afterHours": 3,
      "multiplier": 2
    }
  ],
  "overtimeOnDay": {
    "sunday": 2,
    "publicHoliday": 2.5
  },
  "penalties": [
    {
      "code": "evening_penalty",
      "multiplier": 1.25,
      "fromMinutes": 1080,
      "toMinutes": 1440
    },
    {
      "code": "saturday_penalty",
      "multiplier": 1.25
    },
    {
      "code": "sunday_penalty",
      "multiplier": 1.5
    },
    {
      "code": "public_holiday_penalty",
      "multiplier": 2.25
    }
  ],
  "allowances": [
    {
      "code": "first_aid",
      "name": "First aid allowance",
      "amount": 14.55,
      "ordinaryTime": true,
      "taxable": true
    },
    {
      "code": "laundry_ft",
      "name": "Laundry allowance",
      "amount": 6.42,
      "ordinaryTime": false,
      "taxable": true
    },
    {
      "code": "meal_ot",
      "name": "Meal allowance",
      "amount": 24.56,
      "ordinaryTime": false,
      "taxable": true
    }
  ],
  "minimumEngagementHours": 3,
  "checksum": "9a171b44e767a4339df7e866b18709596370486535f6ced9372c33f2d3788934"
}'::jsonb
where pack.checksum = '14923a360c57875b52a5e37b7d0ec64ab3dc50e371ae15f9297f3d2b5401f4b1'
  and not exists (
    select 1 from public.award_packs as current
    where current.organization_id = pack.organization_id
      and current.checksum = '3165766712fdc8900e5f2f7040bd23088e793342633eed881d4274af46c0640b'
  );

update public.award_packs as pack
set checksum = 'aba08fa4a6e9d75f6a97109211b8f7f94c313b9423f5fc9ad9c229a56ed74fa2',
    payload = '{
  "id": "MA000009",
  "name": "Hospitality Industry (General) Award 2020 [MA000009]",
  "sourceUrl": "https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799290.pdf",
  "clauseSourceUrl": "https://www.fwc.gov.au/documents/awards/word/ma000009.docx",
  "effectiveFrom": "2026-07-01",
  "ordinaryHoursPerWeek": 38,
  "classifications": [
    {
      "code": "INTRO",
      "name": "Introductory level",
      "hourlyRate": 25.74
    },
    {
      "code": "L1",
      "name": "Level 1",
      "hourlyRate": 26.44
    },
    {
      "code": "L2",
      "name": "Level 2",
      "hourlyRate": 27.08
    },
    {
      "code": "L3",
      "name": "Level 3",
      "hourlyRate": 27.97
    },
    {
      "code": "L4",
      "name": "Level 4",
      "hourlyRate": 29.45
    },
    {
      "code": "L5",
      "name": "Level 5",
      "hourlyRate": 31.3
    },
    {
      "code": "L6",
      "name": "Level 6",
      "hourlyRate": 32.13
    }
  ],
  "casualLoadingRate": 0.25,
  "casualLoadingAppliesTo": "ordinary_only",
  "annualLeaveLoading": 0.175,
  "overtime": [
    {
      "afterHours": 0,
      "multiplier": 1.5
    },
    {
      "afterHours": 2,
      "multiplier": 2
    }
  ],
  "overtimeOnDay": {
    "saturday": 2,
    "sunday": 2,
    "publicHoliday": 2.25
  },
  "penalties": [
    {
      "code": "evening_penalty",
      "amountPerHour": 2.95,
      "fromMinutes": 1140,
      "toMinutes": 1440
    },
    {
      "code": "night_penalty",
      "amountPerHour": 4.42,
      "fromMinutes": 0,
      "toMinutes": 420
    },
    {
      "code": "saturday_penalty",
      "multiplier": 1.25
    },
    {
      "code": "sunday_penalty",
      "multiplier": 1.5
    },
    {
      "code": "public_holiday_penalty",
      "multiplier": 2.25
    }
  ],
  "allowances": [
    {
      "code": "meal_ot",
      "name": "Meal allowance",
      "amount": 17.42,
      "ordinaryTime": false,
      "taxable": true
    },
    {
      "code": "laundry_ft",
      "name": "Laundry allowance",
      "amount": 6.16,
      "ordinaryTime": false,
      "taxable": true
    }
  ],
  "minimumEngagementHours": 2,
  "checksum": "693208f35f5a863490dbb152a9892faae3aa90e9a6ab8f1a4de28d46c1870cc2"
}'::jsonb
where pack.checksum = 'ed7b5268a626bfc047b2e41dc05262464bb16dae7ac95dc509ffb191f12c1f1e'
  and not exists (
    select 1 from public.award_packs as current
    where current.organization_id = pack.organization_id
      and current.checksum = 'aba08fa4a6e9d75f6a97109211b8f7f94c313b9423f5fc9ad9c229a56ed74fa2'
  );

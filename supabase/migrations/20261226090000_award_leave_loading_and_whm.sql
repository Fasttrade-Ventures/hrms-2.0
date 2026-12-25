-- Bundled Fair Work packs now carry the annual leave loading and, for Clerks and Retail, casual
-- overtime that includes the casual loading. Companies still on an earlier bundled copy move to
-- the new one; packs a company uploaded keep their own checksum and are untouched. A company
-- holding both earlier copies has only its newer row updated, because checksums are unique
-- per company and that row is the one employees were moved to.

update public.award_packs as pack
set checksum = 'bf77236e19acce734c000a5b0912250dd7bd504187de7e741ab180734bfe406f',
    payload = '{"id":"MA000002","name":"Clerks\u2014Private Sector Award 2020 [MA000002]","sourceUrl":"https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799283.pdf","clauseSourceUrl":"https://www.fwc.gov.au/documents/modern_awards/pdf/ma000002.pdf","effectiveFrom":"2026-07-01","ordinaryHoursPerWeek":38,"classifications":[{"code":"L1Y1","name":"Level 1\u2014Year 1","hourlyRate":26.97},{"code":"L1Y2","name":"Level 1\u2014Year 2","hourlyRate":28.24},{"code":"L1Y3","name":"Level 1\u2014Year 3","hourlyRate":29.11},{"code":"L2Y1","name":"Level 2\u2014Year 1","hourlyRate":29.45},{"code":"L2Y2","name":"Level 2\u2014Year 2","hourlyRate":30},{"code":"L3","name":"Level 3","hourlyRate":31.11},{"code":"CC_PCCS","name":"Call centre principal customer contact specialist","hourlyRate":31.33},{"code":"L4","name":"Level 4","hourlyRate":32.67},{"code":"L5","name":"Level 5","hourlyRate":33.99},{"code":"CC_TA","name":"Call centre technical associate","hourlyRate":37.24}],"casualLoadingRate":0.25,"casualLoadingAppliesTo":"ordinary_only","casualOvertimeIncludesLoading":true,"annualLeaveLoading":0.175,"overtime":[{"afterHours":0,"multiplier":1.5},{"afterHours":2,"multiplier":2}],"overtimeOnDay":{"sunday":2,"publicHoliday":2.5},"penalties":[{"code":"saturday_penalty","multiplier":1.25},{"code":"sunday_penalty","multiplier":2},{"code":"public_holiday_penalty","multiplier":2.5}],"allowances":[],"minimumEngagementHours":3,"checksum":"0864a37eafff089170168d170dd065a473745d61f3eb73a1bf5120a4fc9c0186"}'::jsonb
where pack.id = (
    select earlier.id from public.award_packs as earlier
    where earlier.organization_id = pack.organization_id
      and earlier.checksum in ('ce58e6517d07944b5fb22a0a8e7eed145be6bb95a8415d7bf1f84aa2d5c7981f', 'a3ddbafd3cbed108748b4ebaab09458639879b569b7c378335b5dce4162253e2')
    order by earlier.checksum = 'a3ddbafd3cbed108748b4ebaab09458639879b569b7c378335b5dce4162253e2' desc, earlier.created_at desc
    limit 1
  )
  and not exists (
    select 1 from public.award_packs as current
    where current.organization_id = pack.organization_id
      and current.checksum = 'bf77236e19acce734c000a5b0912250dd7bd504187de7e741ab180734bfe406f'
  );

update public.award_packs as pack
set checksum = '14923a360c57875b52a5e37b7d0ec64ab3dc50e371ae15f9297f3d2b5401f4b1',
    payload = '{"id":"MA000004","name":"General Retail Industry Award 2020 [MA000004]","sourceUrl":"https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799285.pdf","clauseSourceUrl":"https://www.fwc.gov.au/documents/modern_awards/pdf/ma000004.pdf","effectiveFrom":"2026-07-01","ordinaryHoursPerWeek":38,"classifications":[{"code":"RE1","name":"Retail Employee Level 1","hourlyRate":27.81},{"code":"RE2","name":"Retail Employee Level 2","hourlyRate":28.45},{"code":"RE3","name":"Retail Employee Level 3","hourlyRate":28.89},{"code":"RE4","name":"Retail Employee Level 4","hourlyRate":29.45},{"code":"RE5","name":"Retail Employee Level 5","hourlyRate":30.66},{"code":"RE6","name":"Retail Employee Level 6","hourlyRate":31.11},{"code":"RE7","name":"Retail Employee Level 7","hourlyRate":32.67},{"code":"RE8","name":"Retail Employee Level 8","hourlyRate":33.99}],"casualLoadingRate":0.25,"casualLoadingAppliesTo":"ordinary_only","casualOvertimeIncludesLoading":true,"annualLeaveLoading":0.175,"overtime":[{"afterHours":0,"multiplier":1.5},{"afterHours":3,"multiplier":2}],"overtimeOnDay":{"sunday":2,"publicHoliday":2.5},"penalties":[{"code":"evening_penalty","multiplier":1.25,"fromMinutes":1080,"toMinutes":1440},{"code":"saturday_penalty","multiplier":1.25},{"code":"sunday_penalty","multiplier":1.5},{"code":"public_holiday_penalty","multiplier":2.25}],"allowances":[],"minimumEngagementHours":3,"checksum":"035829f0ae46e44c9851397e4dd73cff7fc57b561f4bcb8e71db522abcee3be5"}'::jsonb
where pack.id = (
    select earlier.id from public.award_packs as earlier
    where earlier.organization_id = pack.organization_id
      and earlier.checksum in ('e953b4afd1e79279b37a6ffa248d6e26358c81b80a64b95739d6f9f8e178b3ac', '14c33616d72fab3374a28153bb517dfab197f288cd8105f1c1ff72099e8d01c1')
    order by earlier.checksum = '14c33616d72fab3374a28153bb517dfab197f288cd8105f1c1ff72099e8d01c1' desc, earlier.created_at desc
    limit 1
  )
  and not exists (
    select 1 from public.award_packs as current
    where current.organization_id = pack.organization_id
      and current.checksum = '14923a360c57875b52a5e37b7d0ec64ab3dc50e371ae15f9297f3d2b5401f4b1'
  );

update public.award_packs as pack
set checksum = 'ed7b5268a626bfc047b2e41dc05262464bb16dae7ac95dc509ffb191f12c1f1e',
    payload = '{"id":"MA000009","name":"Hospitality Industry (General) Award 2020 [MA000009]","sourceUrl":"https://www.fwc.gov.au/documents/sites/wage-reviews/2026/pr799290.pdf","clauseSourceUrl":"https://www.fwc.gov.au/documents/awards/word/ma000009.docx","effectiveFrom":"2026-07-01","ordinaryHoursPerWeek":38,"classifications":[{"code":"INTRO","name":"Introductory level","hourlyRate":25.74},{"code":"L1","name":"Level 1","hourlyRate":26.44},{"code":"L2","name":"Level 2","hourlyRate":27.08},{"code":"L3","name":"Level 3","hourlyRate":27.97},{"code":"L4","name":"Level 4","hourlyRate":29.45},{"code":"L5","name":"Level 5","hourlyRate":31.3},{"code":"L6","name":"Level 6","hourlyRate":32.13}],"casualLoadingRate":0.25,"casualLoadingAppliesTo":"ordinary_only","annualLeaveLoading":0.175,"overtime":[{"afterHours":0,"multiplier":1.5},{"afterHours":2,"multiplier":2}],"overtimeOnDay":{"saturday":2,"sunday":2,"publicHoliday":2.25},"penalties":[{"code":"evening_penalty","amountPerHour":2.95,"fromMinutes":1140,"toMinutes":1440},{"code":"night_penalty","amountPerHour":4.42,"fromMinutes":0,"toMinutes":420},{"code":"saturday_penalty","multiplier":1.25},{"code":"sunday_penalty","multiplier":1.5},{"code":"public_holiday_penalty","multiplier":2.25}],"allowances":[],"minimumEngagementHours":2,"checksum":"adbaaf642b0e63c09e8b638d2af6f905a7962377da253c46250bc45946a4b61c"}'::jsonb
where pack.id = (
    select earlier.id from public.award_packs as earlier
    where earlier.organization_id = pack.organization_id
      and earlier.checksum in ('05adff770b8c2d97dde5fa26593a31c2f51a5d0a4c9042b951c08304a01560bc', '0b6fca0d2b15b5b343574b3efa37c686129818609482d5b9b7cba051997d805a')
    order by earlier.checksum = '0b6fca0d2b15b5b343574b3efa37c686129818609482d5b9b7cba051997d805a' desc, earlier.created_at desc
    limit 1
  )
  and not exists (
    select 1 from public.award_packs as current
    where current.organization_id = pack.organization_id
      and current.checksum = 'ed7b5268a626bfc047b2e41dc05262464bb16dae7ac95dc509ffb191f12c1f1e'
  );

alter table public.employee_profiles
  drop constraint if exists employee_profiles_payg_scale_check;

alter table public.employee_profiles
  add constraint employee_profiles_payg_scale_check check (
    payg_scale in (
      'standard',
      'foreign_resident',
      'full_medicare_exemption',
      'half_medicare_exemption',
      'no_tfn_resident',
      'no_tfn_foreign_resident',
      'working_holiday_maker',
      'working_holiday_maker_no_tfn'
    )
  );

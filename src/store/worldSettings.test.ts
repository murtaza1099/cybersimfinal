// Task A4: planning the writes for the org admin's world settings.
import { describe, expect, it } from 'vitest';
import { emptyWorld, planWorldSave, validateWorld, type WorldData } from './dataStore';

const prev = (): WorldData => ({
  settings: { domain: '', officeCity: '', timeZone: 'Asia/Karachi', emailSuite: 'microsoft', chatApp: 'Teams' },
  people: [
    { slot: 'ceo', displayName: 'Omar Siddiqui', jobTitle: 'Chief Executive', phone: '', profileId: null },
    { slot: 'cfo', displayName: 'Lena Fischer', jobTitle: 'CFO', phone: '555-0102', profileId: null },
  ],
  staff: [
    { id: 'e1', name: 'Zara Malik', jobTitle: '', department: '', managerId: null },
    { id: 'e2', name: 'Tom Reid', jobTitle: 'Analyst', department: 'Finance', managerId: null },
  ],
});

describe('planWorldSave', () => {
  it('normalises org settings (lower-case domain, trimmed city, empty -> null)', () => {
    const next = prev();
    next.settings = { ...next.settings, domain: '  Acme.Example ', officeCity: ' Lahore ' };
    expect(planWorldSave(prev(), next).org).toEqual({
      domain: 'acme.example', office_city: 'Lahore', time_zone: 'Asia/Karachi', email_suite: 'microsoft', chat_app: 'Teams',
    });
    expect(planWorldSave(prev(), prev()).org).toMatchObject({ domain: null, office_city: null });
  });

  it('upserts filled slots with every column (PostgREST sends missing columns as null) and deletes cleared ones', () => {
    const next = prev();
    next.people = [
      { slot: 'ceo', displayName: ' Omar  Siddiqui ', jobTitle: 'Chief Executive', phone: '', profileId: null },
      { slot: 'cfo', displayName: '   ', jobTitle: 'CFO', phone: '', profileId: null },
      { slot: 'reception', displayName: 'Front Desk', jobTitle: '', phone: '555-0110', profileId: null },
    ];
    const plan = planWorldSave(prev(), next);
    expect(plan.upsertPeople).toEqual([
      { slot: 'ceo', display_name: 'Omar Siddiqui', job_title: 'Chief Executive', phone: '', profile_id: null },
      { slot: 'reception', display_name: 'Front Desk', job_title: '', phone: '555-0110', profile_id: null },
    ]);
    expect(plan.deleteSlots).toEqual(['cfo']);
  });

  it('updates only staff rows that changed', () => {
    const next = prev();
    next.staff = [{ ...next.staff[0], managerId: 'e2', department: ' Finance ' }, next.staff[1]];
    expect(planWorldSave(prev(), next).staff).toEqual([{ id: 'e1', manager_id: 'e2', department: 'Finance', job_title: null }]);
  });
});

describe('validateWorld', () => {
  it('accepts the empty world', () => expect(validateWorld(emptyWorld())).toEqual({}));
  it('flags a bad domain, an unofficial phone, self-management and a long title', () => {
    const w = prev();
    w.settings.domain = 'not a domain';
    w.people[1].phone = '0300-1234567';
    w.staff[0].managerId = 'e1';
    w.staff[1].jobTitle = 'x'.repeat(81);
    expect(validateWorld(w)).toEqual({
      domain: 'Use a domain like acme.com',
      'people.cfo.phone': 'Use a desk line from 555-0100 to 555-0149',
      'staff.e1.managerId': 'Nobody can be their own manager',
      'staff.e2.jobTitle': 'At most 80 characters',
    });
  });
});

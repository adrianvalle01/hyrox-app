import { programState, prettyRange } from '../js/tz.js';
const cfg={startISO:'2026-12-21',raceISO:'2027-04-18'};
const cases=[
 ['2026-12-18T12:00:00-06:00',0],
 ['2026-12-21T08:59:59-06:00',0],
 ['2026-12-21T09:00:00-06:00',1],
 ['2026-12-27T23:59:00-06:00',1],
 ['2026-12-28T08:59:00-06:00',1],
 ['2026-12-28T09:00:00-06:00',2],
 ['2027-01-04T09:00:00-06:00',3],
 ['2027-03-15T09:00:00-06:00',13],
 ['2027-04-12T08:59:00-06:00',16],
 ['2027-04-12T09:00:00-06:00',17],
 ['2027-04-18T10:00:00-06:00',17],
 ['2027-04-19T10:00:00-06:00',18],
 ['2026-12-21T15:00:00Z',1],  // 09:00 Monterrey == 15:00 UTC
 ['2026-12-21T14:59:59Z',0],
];
let ok=true;
for(const [iso,exp] of cases){const s=programState(new Date(iso),cfg);const pass=s.activeWeek===exp;ok&&=pass;console.log(pass?'PASS':'FAIL',iso,'week',s.activeWeek,'cal',s.calendarWeek,'pending',s.pendingActivation,'days',s.daysToRace,'next',s.nextActivation?.toISOString());}
for(let w=1;w<=17;w++)console.log(w,prettyRange('2026-12-21',w));
console.log(ok?'ALL PASS':'SOME FAILED'); process.exit(ok?0:1);

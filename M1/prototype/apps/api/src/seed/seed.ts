import mongoose from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { models } from '../database/schemas';
import { IdType, ItemStatus, LoanStatus, Role } from '../database/enums';

export const DEMO_PASSWORD = 'password123';

export const DEMO_USERS = [
  { universityId: 'S1001', idType: IdType.STUDENT_ID, name: 'Sara Student', role: Role.STUDENT },
  { universityId: 'S1002', idType: IdType.STUDENT_ID, name: 'Omar Overdue', role: Role.STUDENT },
  { universityId: 'T2001', idType: IdType.STAFF_ID, name: 'Laila LoanDesk', role: Role.LOAN_DESK },
  {
    universityId: 'T2002',
    idType: IdType.STAFF_ID,
    name: 'Samir Safety',
    role: Role.SAFETY_OFFICER,
  },
  {
    universityId: 'T2003',
    idType: IdType.STAFF_ID,
    name: 'Fatma Finance',
    role: Role.FINANCE_OFFICER,
  },
  { universityId: 'T2004', idType: IdType.STAFF_ID, name: 'Adel Admin', role: Role.IT_ADMIN },
  { universityId: 'T2005', idType: IdType.STAFF_ID, name: 'Tarek Staff', role: Role.STUDENT },
];

// [name, category, requiresSafetyBriefing, maxBorrowDays, takeHome]
const ITEMS: [string, string, boolean, number, boolean][] = [
  ['Laser Cutter 60W', 'Fabrication', true, 1, false],
  ['3D Printer Prusa MK4', 'Fabrication', true, 3, false],
  ['CNC Router', 'Fabrication', true, 1, false],
  ['Soldering Station', 'Electronics', true, 7, true],
  ['Arduino Uno Kit', 'Electronics', false, 14, true],
  ['Raspberry Pi 5 Kit', 'Electronics', false, 14, true],
  ['Digital Multimeter', 'Electronics', false, 7, true],
  ['Cordless Drill', 'Power Tools', true, 3, true],
  ['Jigsaw', 'Power Tools', true, 3, false],
  ['Hot Glue Gun', 'Hand Tools', false, 7, true],
  ['Precision Screwdriver Set', 'Hand Tools', false, 7, true],
  ['Digital Caliper', 'Measurement', false, 7, true],
  ['Laser Distance Meter', 'Measurement', false, 7, true],
  ['DSLR Camera', 'Media', false, 5, true],
  ['Tripod', 'Media', false, 5, true],
];

const DAY = 24 * 60 * 60 * 1000;

/** Wipes the database at `uri` and fills it with demo data. Safe to run repeatedly. */
export async function seed(uri: string) {
  const conn = await mongoose.createConnection(uri).asPromise();
  try {
    const m: Record<string, mongoose.Model<any>> = Object.fromEntries(
      models.map((d) => [d.name, conn.model(d.name, d.schema as mongoose.Schema)]),
    );
    await Promise.all(Object.values(m).map((model) => model.deleteMany({})));
    await Promise.all(Object.values(m).map((model) => model.syncIndexes()));

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const users = await m.User.insertMany(
      DEMO_USERS.map((u) => ({
        ...u,
        email: `${u.universityId.toLowerCase()}@uni.example`,
        passwordHash,
      })),
    );
    const byId = (id: string) => users.find((u) => u.universityId === id)!;

    const items = await m.Item.insertMany(
      ITEMS.map(([name, category, requiresSafetyBriefing, maxBorrowDays, takeHome], i) => ({
        name,
        category,
        requiresSafetyBriefing,
        maxBorrowDays,
        takeHome,
        status: ItemStatus.AVAILABLE,
        gpsLat: 30.0444 + i * 0.0001,
        gpsLng: 31.2357 + i * 0.0001,
      })),
    );
    const item = (name: string) => items.find((it) => it.name === name)!;

    // Sara is trained on the laser cutter only (training is per item).
    await m.SafetyTraining.create({
      userId: byId('S1001')._id,
      itemId: item('Laser Cutter 60W')._id,
      recordedById: byId('T2002')._id,
    });

    // Omar has an overdue loan (due 2 days ago) for the fines/overdue demo.
    const meter = item('Digital Multimeter');
    await m.Loan.create({
      itemId: meter._id,
      borrowerId: byId('S1002')._id,
      borrowerUniversityId: 'S1002',
      checkedOutAt: new Date(Date.now() - 9 * DAY),
      dueAt: new Date(Date.now() - 2 * DAY),
      checkedOutById: byId('T2001')._id,
      status: LoanStatus.OVERDUE,
    });
    await m.Item.updateOne({ _id: meter._id }, { status: ItemStatus.BORROWED });

    return { users: users.length, items: items.length };
  } finally {
    await conn.close();
  }
}

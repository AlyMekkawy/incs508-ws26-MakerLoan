import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { IdType, ItemStatus, LoanStatus, Reminder, RequestStatus, Role } from './enums';

const ref = (name: string) => ({ type: MongooseSchema.Types.ObjectId, ref: name, required: true });

@Schema({ timestamps: true })
export class User {
  // Stored trimmed + uppercase; lookups normalise the same way (auth, users, loans, fines, safety).
  @Prop({ required: true, unique: true, trim: true, uppercase: true }) universityId: string;
  @Prop({ required: true, enum: IdType }) idType: IdType;
  @Prop({ required: true }) name: string;
  @Prop({ required: true }) email: string;
  @Prop({ required: true, select: false }) passwordHash: string;
  @Prop({ required: true, enum: Role, default: Role.STUDENT, type: String }) role: Role;
}
export const UserSchema = SchemaFactory.createForClass(User);
export type UserDoc = HydratedDocument<User>;

@Schema({ timestamps: true })
export class Item {
  @Prop({ required: true }) name: string;
  @Prop({ required: true, index: true }) category: string;
  @Prop({
    required: true,
    enum: ItemStatus,
    default: ItemStatus.AVAILABLE,
    index: true,
    type: String,
  })
  status: ItemStatus;
  @Prop({ default: false }) requiresSafetyBriefing: boolean;
  @Prop({ required: true, min: 1 }) maxBorrowDays: number;
  @Prop({ default: false }) takeHome: boolean;
  // GPS is visible to Safety Officer + IT Admin only (stripped in ItemsService)
  @Prop() gpsLat?: number;
  @Prop() gpsLng?: number;
  updatedAt: Date;
}
export const ItemSchema = SchemaFactory.createForClass(Item);
export type ItemDoc = HydratedDocument<Item>;

@Schema({ timestamps: { createdAt: true, updatedAt: false } })
export class BorrowRequest {
  @Prop(ref('Item')) itemId: Types.ObjectId;
  @Prop({ ...ref('User'), index: true }) userId: Types.ObjectId;
  @Prop({ required: true }) universityId: string;
  @Prop({ required: true }) startDate: Date;
  @Prop({ required: true }) endDate: Date;
  @Prop({
    required: true,
    enum: RequestStatus,
    default: RequestStatus.PENDING,
    index: true,
    type: String,
  })
  status: RequestStatus;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) decidedById?: Types.ObjectId;
  @Prop() decisionReason?: string;
  createdAt: Date;
}
export const BorrowRequestSchema = SchemaFactory.createForClass(BorrowRequest);
export type BorrowRequestDoc = HydratedDocument<BorrowRequest>;

@Schema()
export class Loan {
  @Prop({ ...ref('Item'), index: true }) itemId: Types.ObjectId;
  @Prop({ ...ref('User'), index: true }) borrowerId: Types.ObjectId;
  @Prop({ required: true, index: true }) borrowerUniversityId: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'BorrowRequest' }) requestId?: Types.ObjectId;
  @Prop({ required: true }) checkedOutAt: Date;
  @Prop({ required: true, index: true }) dueAt: Date;
  @Prop() returnedAt?: Date;
  @Prop(ref('User')) checkedOutById: Types.ObjectId;
  @Prop({ required: true, enum: LoanStatus, default: LoanStatus.ACTIVE, index: true, type: String })
  status: LoanStatus;
  @Prop({ type: [String], enum: Reminder, default: [] }) remindersSent: Reminder[];
}
export const LoanSchema = SchemaFactory.createForClass(Loan);
export type LoanDoc = HydratedDocument<Loan>;

@Schema()
export class Fine {
  @Prop({ ...ref('Loan'), unique: true }) loanId: Types.ObjectId;
  @Prop({ ...ref('User'), index: true }) borrowerId: Types.ObjectId;
  @Prop({ required: true }) amountEgp: number;
  @Prop({ required: true }) lateDays: number;
  @Prop() paidAt?: Date;
  @Prop() paidAmount?: number;
  @Prop() paidCurrency?: string;
}
export const FineSchema = SchemaFactory.createForClass(Fine);
export type FineDoc = HydratedDocument<Fine>;

@Schema()
export class SafetyTraining {
  @Prop(ref('User')) userId: Types.ObjectId;
  @Prop(ref('Item')) itemId: Types.ObjectId;
  @Prop(ref('User')) recordedById: Types.ObjectId;
  @Prop({ required: true, default: () => new Date() }) recordedAt: Date;
}
export const SafetyTrainingSchema = SchemaFactory.createForClass(SafetyTraining);
SafetyTrainingSchema.index({ userId: 1, itemId: 1 }, { unique: true });
export type SafetyTrainingDoc = HydratedDocument<SafetyTraining>;

@Schema({ timestamps: { createdAt: true, updatedAt: false } })
export class Notification {
  @Prop({ ...ref('User'), index: true }) userId: Types.ObjectId;
  @Prop({ required: true }) type: string;
  @Prop({ required: true }) message: string;
  @Prop() readAt?: Date;
  createdAt: Date;
}
export const NotificationSchema = SchemaFactory.createForClass(Notification);
export type NotificationDoc = HydratedDocument<Notification>;

@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: 'emailoutbox' })
export class EmailOutbox {
  @Prop({ ...ref('User'), index: true }) toUserId: Types.ObjectId;
  @Prop({ required: true }) subject: string;
  @Prop({ required: true }) body: string;
  createdAt: Date;
}
export const EmailOutboxSchema = SchemaFactory.createForClass(EmailOutbox);
export type EmailOutboxDoc = HydratedDocument<EmailOutbox>;

/** Every model; DatabaseModule registers them globally, so any module can @InjectModel(X.name). */
export const models = [
  { name: User.name, schema: UserSchema },
  { name: Item.name, schema: ItemSchema },
  { name: BorrowRequest.name, schema: BorrowRequestSchema },
  { name: Loan.name, schema: LoanSchema },
  { name: Fine.name, schema: FineSchema },
  { name: SafetyTraining.name, schema: SafetyTrainingSchema },
  { name: Notification.name, schema: NotificationSchema },
  { name: EmailOutbox.name, schema: EmailOutboxSchema },
];

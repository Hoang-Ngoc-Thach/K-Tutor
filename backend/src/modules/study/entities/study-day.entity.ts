import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

// Historical marker for a learner activity day.
// Historical study activity used by reminder scheduling.
@Entity('study_days')
@Unique(['userId', 'date'])
export class StudyDay {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  // Calendar day in the study timezone, formatted YYYY-MM-DD.
  @Column({ type: 'varchar', length: 10 })
  date: string;

  @Column({ type: 'int', default: 0 })
  sessions: number;

  @Column({ type: 'int', default: 0 })
  wordsReviewed: number;

  @Column({ type: 'int', default: 0 })
  correctCount: number;

  @CreateDateColumn()
  createdAt: Date;
}

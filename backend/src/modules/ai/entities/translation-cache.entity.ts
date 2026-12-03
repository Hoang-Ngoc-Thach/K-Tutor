import { CreateDateColumn, Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('translation_cache')
export class TranslationCache {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200, unique: true })
  sourceText: string;

  @Column({ type: 'varchar', length: 500 })
  meaningVi: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  partOfSpeech: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  pronunciation: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  exampleKo: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  exampleVi: string | null;

  @CreateDateColumn()
  createdAt: Date;
}

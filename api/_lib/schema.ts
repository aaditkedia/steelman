import { pgTable, text, integer, jsonb, timestamp } from 'drizzle-orm/pg-core';
export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(), editToken: text('edit_token').notNull(), viewToken: text('view_token').notNull(),
  title: text('title').notNull(), step: integer('step').notNull().default(0), state: jsonb('state').notNull(),
  activeMs: integer('active_ms').notNull().default(0), tokens: integer('tokens').notNull().default(0), modelCalls: integer('model_calls').notNull().default(0),
  readiness: integer('readiness'), createdAt: timestamp('created_at').defaultNow().notNull(), updatedAt: timestamp('updated_at').defaultNow().notNull(), finishedAt: timestamp('finished_at'),
});

/*
 * The three schema diagrams on the database slide. Tables, columns, types, keys and links were
 * checked against the database that the migrations in src/server/db/migrations produce
 * (001 to 035). Each card lists a table's main columns; `columnCount` is the real total.
 */

export type SchemaDomain = "accounts" | "academics" | "ai" | "economy";

export type SchemaColumn = {
  name: string;
  type: string;
  /** Part of the primary key. */
  pk?: boolean;
  /** The table this foreign key points to. */
  fk?: string;
  unique?: boolean;
};

export type SchemaTable = {
  name: string;
  domain: SchemaDomain;
  /** Place in the diagram: 0 to 4 from the left, top row or bottom row. */
  col: number;
  row: 0 | 1;
  columnCount: number;
  columns: readonly SchemaColumn[];
};

export type SchemaLink = {
  /** The parent: the table that is pointed to. */
  from: string;
  /** The child, and its foreign-key column. */
  to: string;
  column: string;
  /**
   * side: from the parent's right edge to the foreign-key row.
   * vertical: straight up or down to the table above or below.
   * bus: along the free space between the two rows.
   */
  route: "side" | "vertical" | "bus";
  /** side: where the line turns, as a part of the gap. bus: sideways shift in px. */
  offset?: number;
  /** The foreign key may be empty. */
  optional?: boolean;
  /** One to one instead of one to many. */
  single?: boolean;
};

export type SchemaDiagramData = {
  id: string;
  label: string;
  /** One sentence on what the diagram shows, in a free place of the grid. */
  note: { title: string; text: string; col: number; row: 0 | 1; span: number };
  cardWidth: number;
  rowGap: number;
  tables: readonly SchemaTable[];
  links: readonly SchemaLink[];
};

export const TOTAL_TABLES = 70;

const USERS: Pick<SchemaTable, "name" | "domain" | "columnCount" | "columns"> = {
  name: "users",
  domain: "accounts",
  columnCount: 21,
  columns: [
    { name: "id", type: "uuid", pk: true },
    { name: "email", type: "text", unique: true },
    { name: "name", type: "text" },
    { name: "role", type: "text" },
    { name: "status", type: "text" },
  ],
};

export const SCHEMA_DIAGRAMS: readonly SchemaDiagramData[] = [
  {
    id: "academics",
    label: "Academics & Exams",
    note: {
      title: "One curriculum chain",
      text: "Faculty, department, course and exam are linked step by step by foreign keys.",
      col: 0,
      row: 1,
      span: 2,
    },
    cardWidth: 198,
    rowGap: 70,
    tables: [
      {
        name: "faculties",
        domain: "academics",
        col: 0,
        row: 0,
        columnCount: 7,
        columns: [
          { name: "id", type: "uuid", pk: true },
          { name: "slug", type: "text", unique: true },
          { name: "name", type: "text" },
          { name: "is_active", type: "boolean" },
        ],
      },
      {
        name: "departments",
        domain: "academics",
        col: 1,
        row: 0,
        columnCount: 7,
        columns: [
          { name: "id", type: "uuid", pk: true },
          { name: "faculty_id", type: "uuid", fk: "faculties" },
          { name: "slug", type: "text", unique: true },
          { name: "name", type: "text" },
        ],
      },
      {
        name: "courses",
        domain: "academics",
        col: 2,
        row: 0,
        columnCount: 9,
        columns: [
          { name: "id", type: "uuid", pk: true },
          { name: "department_id", type: "uuid", fk: "departments" },
          { name: "code", type: "text" },
          { name: "name", type: "text" },
          { name: "level", type: "text" },
        ],
      },
      {
        name: "universities",
        domain: "academics",
        col: 2,
        row: 1,
        columnCount: 11,
        columns: [
          { name: "id", type: "uuid", pk: true },
          { name: "slug", type: "text", unique: true },
          { name: "name", type: "text" },
          { name: "city", type: "text" },
        ],
      },
      {
        name: "exams",
        domain: "academics",
        col: 3,
        row: 0,
        columnCount: 40,
        columns: [
          { name: "id", type: "uuid", pk: true },
          { name: "course_id", type: "uuid", fk: "courses" },
          { name: "university_id", type: "uuid", fk: "universities" },
          { name: "submitted_by", type: "uuid", fk: "users" },
          { name: "title", type: "text" },
          { name: "exam_type", type: "text" },
          { name: "year_start", type: "integer" },
        ],
      },
      { ...USERS, col: 3, row: 1 },
      {
        name: "exam_submissions",
        domain: "academics",
        col: 4,
        row: 0,
        columnCount: 11,
        columns: [
          { name: "exam_id", type: "uuid", pk: true, fk: "exams" },
          { name: "reviewed_by", type: "uuid", fk: "users" },
          { name: "submitter_note", type: "text" },
          { name: "review_note", type: "text" },
          { name: "reviewed_at", type: "timestamptz" },
        ],
      },
      {
        name: "mock_exam_attempts",
        domain: "academics",
        col: 4,
        row: 1,
        columnCount: 14,
        columns: [
          { name: "id", type: "uuid", pk: true },
          { name: "user_id", type: "uuid", fk: "users" },
          { name: "answers", type: "jsonb" },
          { name: "score", type: "integer" },
          { name: "passed", type: "boolean" },
          { name: "xp_awarded", type: "integer" },
        ],
      },
    ],
    links: [
      {
        from: "faculties",
        to: "departments",
        column: "faculty_id",
        route: "side",
        offset: 0.55,
        optional: true,
      },
      {
        from: "departments",
        to: "courses",
        column: "department_id",
        route: "side",
        offset: 0.55,
        optional: true,
      },
      {
        from: "courses",
        to: "exams",
        column: "course_id",
        route: "side",
        offset: 0.66,
        optional: true,
      },
      {
        from: "universities",
        to: "exams",
        column: "university_id",
        route: "side",
        offset: 0.5,
        optional: true,
      },
      { from: "users", to: "exams", column: "submitted_by", route: "vertical", optional: true },
      { from: "exams", to: "exam_submissions", column: "exam_id", route: "side", single: true },
      {
        from: "users",
        to: "exam_submissions",
        column: "reviewed_by",
        route: "side",
        offset: 0.5,
        optional: true,
      },
      {
        from: "users",
        to: "mock_exam_attempts",
        column: "user_id",
        route: "side",
        offset: 0.66,
        optional: true,
      },
    ],
  },
  {
    id: "ai",
    label: "AI Study Engine",
    note: {
      title: "One owner per row",
      text: "Every AI Study table also links to users through its own user_id.",
      col: 4,
      row: 0,
      span: 1,
    },
    cardWidth: 204,
    rowGap: 88,
    tables: [
      { ...USERS, col: 0, row: 0 },
      {
        name: "ai_study_folders",
        domain: "ai",
        col: 0,
        row: 1,
        columnCount: 5,
        columns: [
          { name: "id", type: "text", pk: true },
          { name: "user_id", type: "uuid", fk: "users" },
          { name: "name", type: "text" },
          { name: "color", type: "text" },
        ],
      },
      {
        name: "ai_study_sets",
        domain: "ai",
        col: 1,
        row: 0,
        columnCount: 16,
        columns: [
          { name: "id", type: "text", pk: true },
          { name: "user_id", type: "uuid", fk: "users" },
          { name: "folder_id", type: "text", fk: "ai_study_folders" },
          { name: "title", type: "text" },
          { name: "subject", type: "text" },
          { name: "data_json", type: "jsonb" },
        ],
      },
      {
        name: "ai_study_documents",
        domain: "ai",
        col: 2,
        row: 0,
        columnCount: 17,
        columns: [
          { name: "id", type: "text", pk: true },
          { name: "study_set_id", type: "text", fk: "ai_study_sets" },
          { name: "title", type: "text" },
          { name: "file_ext", type: "text" },
          { name: "sha256", type: "text" },
          { name: "extracted_text", type: "text" },
        ],
      },
      {
        name: "ai_study_jobs",
        domain: "ai",
        col: 3,
        row: 0,
        columnCount: 26,
        columns: [
          { name: "id", type: "text", pk: true },
          { name: "document_id", type: "text", fk: "ai_study_documents" },
          { name: "status", type: "text" },
          { name: "stage", type: "text" },
          { name: "retry_count", type: "integer" },
          { name: "locked_at", type: "timestamptz" },
        ],
      },
      {
        name: "ai_study_quiz_attempts",
        domain: "ai",
        col: 1,
        row: 1,
        columnCount: 12,
        columns: [
          { name: "id", type: "text", pk: true },
          { name: "study_set_id", type: "text", fk: "ai_study_sets" },
          { name: "mode", type: "text" },
          { name: "score_pct", type: "integer" },
          { name: "weak_topics_json", type: "jsonb" },
        ],
      },
      {
        name: "ai_study_flashcard_progress",
        domain: "ai",
        col: 2,
        row: 1,
        columnCount: 11,
        columns: [
          { name: "study_set_id", type: "text", pk: true, fk: "ai_study_sets" },
          { name: "card_id", type: "text", pk: true },
          { name: "mastery", type: "text" },
          { name: "srs_due", type: "bigint" },
          { name: "srs_ease", type: "real" },
        ],
      },
      {
        name: "ai_study_mistakes",
        domain: "ai",
        col: 3,
        row: 1,
        columnCount: 12,
        columns: [
          { name: "study_set_id", type: "text", pk: true, fk: "ai_study_sets" },
          { name: "question_id", type: "text", pk: true },
          { name: "question_text", type: "text" },
          { name: "miss_count", type: "integer" },
          { name: "resolved", type: "boolean" },
        ],
      },
      {
        name: "ai_study_chat_sessions",
        domain: "ai",
        col: 4,
        row: 1,
        columnCount: 8,
        columns: [
          { name: "id", type: "text", pk: true },
          { name: "study_set_id", type: "text", fk: "ai_study_sets" },
          { name: "title", type: "text" },
          { name: "messages_json", type: "jsonb" },
          { name: "active_mode", type: "text" },
        ],
      },
    ],
    links: [
      { from: "users", to: "ai_study_folders", column: "user_id", route: "vertical" },
      { from: "users", to: "ai_study_sets", column: "user_id", route: "side", offset: 0.62 },
      {
        from: "ai_study_folders",
        to: "ai_study_sets",
        column: "folder_id",
        route: "side",
        offset: 0.54,
        optional: true,
      },
      {
        from: "ai_study_sets",
        to: "ai_study_documents",
        column: "study_set_id",
        route: "side",
        offset: 0.58,
        optional: true,
      },
      {
        from: "ai_study_documents",
        to: "ai_study_jobs",
        column: "document_id",
        route: "side",
        offset: 0.58,
        optional: true,
      },
      { from: "ai_study_sets", to: "ai_study_quiz_attempts", column: "study_set_id", route: "bus" },
      {
        from: "ai_study_sets",
        to: "ai_study_flashcard_progress",
        column: "study_set_id",
        route: "bus",
      },
      { from: "ai_study_sets", to: "ai_study_mistakes", column: "study_set_id", route: "bus" },
      {
        from: "ai_study_sets",
        to: "ai_study_chat_sessions",
        column: "study_set_id",
        route: "bus",
        optional: true,
      },
    ],
  },
  {
    id: "economy",
    label: "Accounts & Economy",
    note: {
      title: "One users table",
      text: "XP, payouts, referrals, sessions and the audit trail all point back to it.",
      col: 0,
      row: 1,
      span: 1,
    },
    cardWidth: 198,
    rowGap: 88,
    tables: [
      { ...USERS, col: 0, row: 0 },
      {
        name: "xp_ledger",
        domain: "economy",
        col: 1,
        row: 0,
        columnCount: 8,
        columns: [
          { name: "id", type: "uuid", pk: true },
          { name: "user_id", type: "uuid", fk: "users" },
          { name: "amount", type: "integer" },
          { name: "reason", type: "text" },
          { name: "reference_id", type: "text" },
          { name: "is_withdrawable", type: "boolean" },
        ],
      },
      {
        name: "withdrawals",
        domain: "economy",
        col: 2,
        row: 0,
        columnCount: 20,
        columns: [
          { name: "id", type: "text", pk: true },
          { name: "user_id", type: "uuid", fk: "users" },
          { name: "method", type: "text" },
          { name: "amount_etb", type: "integer" },
          { name: "xp_deducted", type: "integer" },
          { name: "status", type: "text" },
        ],
      },
      {
        name: "referrals",
        domain: "economy",
        col: 3,
        row: 0,
        columnCount: 7,
        columns: [
          { name: "id", type: "uuid", pk: true },
          { name: "referrer_id", type: "uuid", fk: "users" },
          { name: "referred_id", type: "uuid", fk: "users", unique: true },
          { name: "counted", type: "boolean" },
          { name: "xp", type: "integer" },
        ],
      },
      {
        name: "reading_days",
        domain: "academics",
        col: 4,
        row: 0,
        columnCount: 3,
        columns: [
          { name: "user_id", type: "uuid", pk: true, fk: "users" },
          { name: "day", type: "date", pk: true },
          { name: "seconds", type: "integer" },
        ],
      },
      {
        name: "mock_exam_attempts",
        domain: "academics",
        col: 1,
        row: 1,
        columnCount: 14,
        columns: [
          { name: "id", type: "uuid", pk: true },
          { name: "user_id", type: "uuid", fk: "users" },
          { name: "score", type: "integer" },
          { name: "passed", type: "boolean" },
          { name: "xp_awarded", type: "integer" },
        ],
      },
      {
        name: "sessions",
        domain: "accounts",
        col: 2,
        row: 1,
        columnCount: 7,
        columns: [
          { name: "id", type: "text", pk: true },
          { name: "user_id", type: "uuid", fk: "users" },
          { name: "created_at", type: "timestamptz" },
          { name: "expires_at", type: "timestamptz" },
        ],
      },
      {
        name: "role_requests",
        domain: "accounts",
        col: 3,
        row: 1,
        columnCount: 14,
        columns: [
          { name: "id", type: "uuid", pk: true },
          { name: "user_id", type: "uuid", fk: "users" },
          { name: "requested_role", type: "text" },
          { name: "reason", type: "text" },
          { name: "status", type: "text" },
        ],
      },
      {
        name: "audit_logs",
        domain: "accounts",
        col: 4,
        row: 1,
        columnCount: 10,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "actor_id", type: "uuid", fk: "users" },
          { name: "action", type: "text" },
          { name: "entity_type", type: "text" },
          { name: "metadata", type: "jsonb" },
        ],
      },
    ],
    links: [
      { from: "users", to: "xp_ledger", column: "user_id", route: "bus" },
      { from: "users", to: "withdrawals", column: "user_id", route: "bus" },
      { from: "users", to: "referrals", column: "referrer_id", route: "bus", offset: -14 },
      {
        from: "users",
        to: "referrals",
        column: "referred_id",
        route: "bus",
        offset: 14,
        single: true,
      },
      { from: "users", to: "reading_days", column: "user_id", route: "bus" },
      {
        from: "users",
        to: "mock_exam_attempts",
        column: "user_id",
        route: "bus",
        optional: true,
      },
      { from: "users", to: "sessions", column: "user_id", route: "bus" },
      { from: "users", to: "role_requests", column: "user_id", route: "bus" },
      { from: "users", to: "audit_logs", column: "actor_id", route: "bus", optional: true },
    ],
  },
];

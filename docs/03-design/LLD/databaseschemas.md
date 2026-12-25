## Table `schema_migrations`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `name` | `text` | Primary |
| `applied_at` | `timestamptz` |  |

## Table `branches`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int2` | Primary Identity |
| `name` | `text` |  Unique |
| `status` | `text` |  |
| `created_at` | `timestamptz` |  |
| `live_from` | `date` |  Nullable |
| `official_at` | `timestamptz` |  Nullable |
| `official_by` | `int4` |  Nullable |

## Table `users`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int4` | Primary Identity |
| `username` | `text` |  Unique |
| `display_name` | `text` |  |
| `role` | `text` |  |
| `password_hash` | `text` |  |
| `is_active` | `bool` |  |
| `created_at` | `timestamptz` |  |
| `email` | `text` |  Nullable |

## Table `sessions`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int8` | Primary Identity |
| `user_id` | `int4` |  |
| `token_hash` | `text` |  Unique |
| `created_at` | `timestamptz` |  |
| `expires_at` | `timestamptz` |  |
| `last_seen_at` | `timestamptz` |  Nullable |
| `revoked_at` | `timestamptz` |  Nullable |

## Table `teachers`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int4` | Primary Identity |
| `full_name` | `text` |  |
| `phone` | `text` |  Nullable |
| `branch_id` | `int2` |  |
| `is_active` | `bool` |  |
| `created_at` | `timestamptz` |  |

## Table `circles`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int4` | Primary Identity |
| `branch_id` | `int2` |  |
| `teacher_id` | `int4` |  |
| `name` | `text` |  |
| `gender` | `text` |  |
| `meeting_days` | `int2` |  |
| `status` | `text` |  |
| `created_at` | `timestamptz` |  |

## Table `students`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int4` | Primary Identity |
| `full_name` | `text` |  |
| `name_key` | `text` |  |
| `gender` | `text` |  |
| `birth_year` | `int2` |  Nullable |
| `circle_id` | `int4` |  |
| `guardian_phone` | `text` |  Nullable |
| `enrolled_on` | `date` |  |
| `status` | `text` |  |
| `memorization_direction` | `text` |  |
| `notebook_order` | `int4` |  |
| `created_at` | `timestamptz` |  |
| `updated_at` | `timestamptz` |  |
| `initial_hifz_unit` | `text` |  Nullable |
| `initial_hifz_from` | `int2` |  Nullable |
| `initial_hifz_to` | `int2` |  Nullable |
| `status_since` | `date` |  Nullable |

## Table `student_transfers`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int8` | Primary Identity |
| `student_id` | `int4` |  |
| `from_circle_id` | `int4` |  |
| `to_circle_id` | `int4` |  |
| `transferred_on` | `date` |  |
| `by_user_id` | `int4` |  |
| `created_at` | `timestamptz` |  |

## Table `grade_scale`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `code` | `text` | Primary |
| `label` | `text` |  Unique |
| `sort_order` | `int2` |  |
| `is_active` | `bool` |  |

## Table `settings`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `key` | `text` | Primary |
| `value` | `jsonb` |  |
| `updated_by` | `int4` |  Nullable |
| `updated_at` | `timestamptz` |  |

## Table `week_submissions`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int8` | Primary Identity |
| `circle_id` | `int4` |  |
| `week_start` | `date` |  |
| `meeting_days` | `int2` |  |
| `idempotency_key` | `uuid` |  |
| `submitted_by` | `int4` |  |
| `submitted_at` | `timestamptz` |  |
| `revision` | `int2` |  |
| `locked_at` | `timestamptz` |  Nullable |
| `source` | `text` |  |

## Table `weekly_records`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `submission_id` | `int8` | Primary |
| `student_id` | `int4` | Primary |
| `week_start` | `date` |  |
| `absence_days` | `int2` |  |
| `excuse_days` | `int2` |  |
| `hifz_unit` | `text` |  |
| `hifz_from` | `int2` |  |
| `hifz_to` | `int2` |  |
| `review_unit` | `text` |  Nullable |
| `review_from` | `int2` |  Nullable |
| `review_to` | `int2` |  Nullable |
| `grade` | `text` |  |
| `note` | `text` |  Nullable |
| `regression_confirmed` | `bool` |  |
| `hifz_from_ayah` | `int2` |  Nullable |
| `hifz_to_ayah` | `int2` |  Nullable |
| `review_from_ayah` | `int2` |  Nullable |
| `review_to_ayah` | `int2` |  Nullable |

## Table `audit_log`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int8` | Primary Identity |
| `at` | `timestamptz` |  |
| `user_id` | `int4` |  Nullable |
| `action` | `text` |  |
| `entity` | `text` |  |
| `entity_id` | `text` |  Nullable |
| `details` | `jsonb` |  Nullable |

## Table `processed_commands`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `idempotency_key` | `uuid` | Primary |
| `submission_id` | `int8` |  |
| `user_id` | `int4` |  |
| `processed_at` | `timestamptz` |  |

## Table `monthly_reports`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `circle_id` | `int4` | Primary |
| `month` | `text` | Primary |
| `status` | `text` |  |
| `supervisor_approved_by` | `int4` |  Nullable |
| `supervisor_approved_at` | `timestamptz` |  Nullable |
| `manager_approved_by` | `int4` |  Nullable |
| `manager_approved_at` | `timestamptz` |  Nullable |
| `returned_by` | `int4` |  Nullable |
| `returned_at` | `timestamptz` |  Nullable |
| `return_note` | `text` |  Nullable |
| `snapshot` | `jsonb` |  Nullable |
| `updated_at` | `timestamptz` |  |

## Table `notifications`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int8` | Primary Identity |
| `user_id` | `int4` |  |
| `kind` | `text` |  |
| `title` | `text` |  |
| `body` | `text` |  |
| `link` | `text` |  Nullable |
| `dedupe_key` | `text` |  Nullable |
| `created_at` | `timestamptz` |  |
| `read_at` | `timestamptz` |  Nullable |
| `ref_branch_id` | `int2` |  Nullable |
| `ref_week` | `date` |  Nullable |
| `announcement_id` | `int8` |  Nullable |

## Table `push_subscriptions`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int8` | Primary Identity |
| `user_id` | `int4` |  |
| `endpoint` | `text` |  Unique |
| `p256dh` | `text` |  |
| `auth` | `text` |  |
| `created_at` | `timestamptz` |  |

## Table `week_edit_requests`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int8` | Primary Identity |
| `submission_id` | `int8` |  |
| `revision` | `int2` |  |
| `fields` | `_text` |  |
| `status` | `text` |  |
| `requested_by` | `int4` |  |
| `requested_at` | `timestamptz` |  |
| `decided_by` | `int4` |  Nullable |
| `decided_at` | `timestamptz` |  Nullable |

## Table `roles`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `code` | `text` | Primary |
| `label` | `text` |  Unique |
| `workspace` | `text` |  |
| `scope` | `text` |  |
| `one_per_branch` | `bool` |  |
| `is_system` | `bool` |  |

## Table `role_permissions`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `role` | `text` | Primary |
| `permission` | `text` | Primary |

## Table `user_permissions`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `user_id` | `int4` | Primary |
| `permission` | `text` | Primary |
| `effect` | `text` |  |
| `granted_by` | `int4` |  Nullable |
| `granted_at` | `timestamptz` |  |

## Table `user_branches`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `user_id` | `int4` | Primary |
| `branch_id` | `int2` | Primary |

## Table `position_units`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `code` | `text` | Primary |
| `max_n` | `int2` |  |
| `has_ayahs` | `bool` |  |

## Table `notification_channel_prefs`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `user_id` | `int4` | Primary |
| `channel` | `text` | Primary |
| `enabled` | `bool` |  |
| `updated_at` | `timestamptz` |  |

## Table `notification_deliveries`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `notification_id` | `int8` | Primary |
| `channel` | `text` | Primary |
| `status` | `text` |  |
| `attempts` | `int2` |  |
| `last_error` | `text` |  Nullable |
| `updated_at` | `timestamptz` |  |

## Table `announcements`

### Columns

| Name | Type | Constraints |
|------|------|-------------|
| `id` | `int8` | Primary Identity |
| `sender_id` | `int4` |  |
| `kind` | `text` |  |
| `body` | `text` |  |
| `target` | `jsonb` |  |
| `created_at` | `timestamptz` |  |


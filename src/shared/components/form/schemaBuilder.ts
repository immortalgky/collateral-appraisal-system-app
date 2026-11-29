import { z } from 'zod';
import type { FormField, LocationSelectorField } from './types';
import { evaluateConditions, getNestedValue } from './conditions';
import { vmsg } from './validationMessage';
import {
  isRangeOutOfOrder,
  machineLockKey,
  machinePartialKey,
} from '../../utils/machineRegistration';

// =============================================================================
// Types
// =============================================================================

export interface MergeSchemaOptions {
  /** Which schema takes priority on overlapping fields. Default: 'field-wins' */
  priority?: 'field-wins' | 'base-wins';
}

type ShapeNode = z.ZodTypeAny | { [key: string]: ShapeNode };

// =============================================================================
// Internal: Field → Zod type mapping
// =============================================================================

/**
 * Returns true if the field has any conditional props that require
 * the schema field to be optional (enforced via superRefine instead).
 */
function hasConditions(field: FormField): boolean {
  return !!(
    field.requiredWhen ||
    field.showWhen ||
    field.hideWhen ||
    field.disableWhen ||
    field.enableWhen
  );
}

/**
 * Maps a single FormField config to its corresponding Zod type.
 * Static `required: true` (without conditions) keeps the field required.
 * Fields with conditions are made optional — enforced by superRefine.
 */
function buildZodTypeForField(field: FormField): z.ZodTypeAny {
  const conditional = hasConditions(field);
  const staticRequired = field.required === true && !conditional;
  // Messages are tokens, not sentences: the field's label is put in where the error is shown.
  const requiredMsg = vmsg('required');

  let schema: z.ZodTypeAny;

  switch (field.type) {
    case 'text-input': {
      let s = staticRequired
        ? z.string({ required_error: requiredMsg, invalid_type_error: requiredMsg })
        : z.string();
      if (staticRequired) s = s.min(1, requiredMsg);
      if (field.minLength != null)
        s = s.min(field.minLength, vmsg('minLength', { min: field.minLength }));
      if (field.maxLength != null)
        s = s.max(field.maxLength, vmsg('maxLength', { max: field.maxLength }));
      if (field.formatPattern) {
        s = s.regex(
          new RegExp(field.formatPattern),
          field.formatPatternMessage ?? vmsg('invalidFormat'),
        );
      }
      // Only the order of a run is checked: the older formats stored before the boxes must still save.
      schema = field.machineRegistration
        ? s.refine(v => !isRangeOutOfOrder(v), vmsg('machineRangeOrder'))
        : s;
      break;
    }

    case 'textarea': {
      let s = staticRequired
        ? z.string({ required_error: requiredMsg, invalid_type_error: requiredMsg })
        : z.string();
      if (staticRequired) s = s.min(1, requiredMsg);
      if (field.maxLength != null)
        s = s.max(field.maxLength, vmsg('maxLength', { max: field.maxLength }));
      if (field.formatPattern) {
        s = s.regex(
          new RegExp(field.formatPattern),
          field.formatPatternMessage ?? vmsg('invalidFormat'),
        );
      }
      schema = s;
      break;
    }

    case 'number-input': {
      const needsAllowZeroGuard = staticRequired && field.allowZero;

      // For allowZero required fields, use z.number() (not z.coerce) so that
      // null/undefined/'' are rejected with the required message instead of
      // being silently coerced to 0.  Manual coercion happens in preprocess.
      let n = needsAllowZeroGuard
        ? z.number({ required_error: requiredMsg, invalid_type_error: requiredMsg })
        : z.coerce.number();

      if (field.min != null) n = n.min(field.min, vmsg('minValue', { min: field.min }));
      if (field.max != null) n = n.max(field.max, vmsg('maxValue', { max: field.max }));
      if (field.allowNegative === false) n = n.nonnegative(vmsg('minValue', { min: 0 }));
      if (field.decimalPlaces != null && field.decimalPlaces >= 0) {
        n = n.multipleOf(
          Math.pow(10, -field.decimalPlaces),
          field.decimalPlaces === 0
            ? vmsg('wholeNumber')
            : vmsg('maxDecimals', { max: field.decimalPlaces }),
        );
      }
      // Refining turns the ZodNumber into a ZodEffects, so the checks below go on a wider variable.
      let checked: z.ZodType<number> = n;
      if (field.maxIntegerDigits != null) {
        const maxInt = field.maxIntegerDigits;
        checked = checked.refine(val => Math.trunc(Math.abs(val)).toString().length <= maxInt, {
          message: vmsg('maxIntegerDigits', { max: maxInt }),
        });
      }
      // Enforce "required": treat 0 as empty unless allowZero is set.
      if (staticRequired && !field.allowZero) {
        checked = checked.refine(val => val !== 0, { message: requiredMsg });
      }

      if (needsAllowZeroGuard) {
        // Manually coerce valid input to number; leave null/undefined/'' as
        // undefined so z.number({ required_error }) rejects with the right msg.
        schema = z.preprocess(
          val => (val == null || val === '' ? undefined : Number(val)),
          checked,
        );
      } else {
        schema = checked;
      }
      break;
    }

    case 'date-input':
    case 'datetime-input': {
      let s = staticRequired
        ? z.string({ required_error: requiredMsg, invalid_type_error: requiredMsg })
        : z.string();
      if (staticRequired) s = s.min(1, requiredMsg);
      if (field.formatPattern) {
        s = s.regex(
          new RegExp(field.formatPattern),
          field.formatPatternMessage ?? vmsg('invalidFormat'),
        );
      }
      schema = s;
      break;
    }

    case 'boolean-toggle':
      // `nullable` is only the toggle's look (neither side chosen); a field that is not required is
      // made nullable below, and a required one rejects null.
      schema = z.boolean();
      break;

    case 'checkbox':
    case 'switch':
      schema = z.boolean();
      break;

    case 'string-toggle':
      schema = staticRequired
        ? z
            .string({ required_error: requiredMsg, invalid_type_error: requiredMsg })
            .min(1, requiredMsg)
        : z.string();
      break;

    case 'select-input':
    case 'dropdown':
    case 'radio-group':
      schema = staticRequired
        ? z
            .string({ required_error: requiredMsg, invalid_type_error: requiredMsg })
            .min(1, requiredMsg)
        : z.string();
      break;
    case 'parameter-search':
      schema = staticRequired
        ? z
            .string({ required_error: requiredMsg, invalid_type_error: requiredMsg })
            .min(1, requiredMsg)
        : z.string();
      break;

    case 'checkbox-group': {
      const arr = z.array(z.string());
      schema = staticRequired ? arr.min(1, requiredMsg) : arr;
      break;
    }

    case 'appraisal-selector':
    case 'location-selector':
      schema = staticRequired
        ? z
            .string({ required_error: requiredMsg, invalid_type_error: requiredMsg })
            .min(1, requiredMsg)
        : z.string();
      break;

    case 'field-array': {
      // Recursively build element schema from child fields
      const elementShape = buildNestedShape(field.fields);

      // Attach element-level superRefine if any children have conditions
      const elementRefinement = buildConditionalRefinement(field.fields, { stripFlags: true });
      let elementSchema: z.ZodTypeAny = elementRefinement
        ? z.object(elementShape).superRefine(elementRefinement)
        : z.object(elementShape);

      // Untouched rows are left out of the validation, but stay in the array where they are
      const skipRow = field.skipRow;
      if (skipRow) {
        const rowSchema = elementSchema;
        elementSchema = z.any().transform((row, ctx) => {
          if (skipRow(row)) return row;
          const parsed = rowSchema.safeParse(row);
          if (parsed.success) return parsed.data;
          // Paths are relative to the row; zod puts the row's index in front
          parsed.error.issues.forEach(issue => ctx.addIssue(issue as z.IssueData));
          return z.NEVER;
        });
      }

      let arr = z.array(elementSchema);
      const minItems = staticRequired ? (field.minItems ?? 1) : 0;
      const minMessage = vmsg('minItems', { min: minItems });
      // With skipped rows the minimum is of the rows that count, so it is checked on them below
      if (minItems > 0 && !skipRow) arr = arr.min(minItems, minMessage);
      if (field.maxItems != null)
        arr = arr.max(field.maxItems, vmsg('maxItems', { max: field.maxItems }));
      schema =
        minItems > 0 && skipRow
          ? arr.superRefine((rows, ctx) => {
              if (rows.filter(row => !skipRow(row)).length < minItems)
                ctx.addIssue({ code: z.ZodIssueCode.custom, message: minMessage });
            })
          : arr;
      break;
    }

    default:
      schema = z.unknown();
  }

  // Make optional if not statically required or has conditions
  if (!staticRequired) {
    schema = schema.nullable().optional();
  }

  return schema;
}

// =============================================================================
// Internal: Nested shape builder
// =============================================================================

/**
 * Builds a nested shape tree from fields, handling dotted names.
 * "detail.loanDetail.bankingSegment" → { detail: { loanDetail: { bankingSegment: z.string() } } }
 */
function buildNestedShape(fields: FormField[]): Record<string, z.ZodTypeAny> {
  const tree: Record<string, ShapeNode> = {};

  for (const field of fields) {
    const zodType = buildZodTypeForField(field);
    const segments = field.name.split('.');

    // For location-selector, also emit auxiliary fields so Zod doesn't strip them
    if (field.type === 'location-selector') {
      const loc = field as LocationSelectorField;
      const optionalString = z.string().nullable().optional();
      if (loc.districtField) tree[loc.districtField] = optionalString;
      if (loc.provinceField) tree[loc.provinceField] = optionalString;
      if (loc.postcodeField) tree[loc.postcodeField] = optionalString;
      if (loc.subDistrictNameField) tree[loc.subDistrictNameField] = optionalString;
    }

    // The half-typed flag has to be in the shape for the refinement to read it; the refinement removes it
    if (field.type === 'text-input' && field.machineRegistration) {
      tree[machinePartialKey(field.name)] = z.boolean().nullable().optional();
      tree[machineLockKey(field.name)] = z.boolean().nullable().optional();
    }

    if (segments.length === 1) {
      // Flat name — direct assignment
      tree[segments[0]] = zodType;
    } else {
      // Dotted name — build nested tree
      let current = tree;
      for (let i = 0; i < segments.length - 1; i++) {
        const seg = segments[i];
        if (!current[seg] || current[seg] instanceof z.ZodType) {
          current[seg] = {};
        }
        current = current[seg] as Record<string, ShapeNode>;
      }
      current[segments[segments.length - 1]] = zodType;
    }
  }

  return shapeNodeToZod(tree);
}

/** Recursively convert ShapeNode tree to Record<string, ZodTypeAny> */
function shapeNodeToZod(tree: Record<string, ShapeNode>): Record<string, z.ZodTypeAny> {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const [key, value] of Object.entries(tree)) {
    if (value instanceof z.ZodType) {
      shape[key] = value;
    } else {
      shape[key] = z.object(shapeNodeToZod(value));
    }
  }
  return shape;
}

// =============================================================================
// Internal: Deep merge for nested ZodObjects
// =============================================================================

function isZodObject(schema: z.ZodTypeAny): boolean {
  return schema._def?.typeName === 'ZodObject';
}

function deepMergeShapes(
  base: Record<string, z.ZodTypeAny>,
  override: Record<string, z.ZodTypeAny>,
  priority: 'field-wins' | 'base-wins',
): Record<string, z.ZodTypeAny> {
  const result = { ...base };

  for (const [key, overrideValue] of Object.entries(override)) {
    const baseValue = result[key];

    if (baseValue && isZodObject(baseValue) && isZodObject(overrideValue)) {
      // Both are ZodObjects — recursively deep merge
      const baseInner = (baseValue as z.ZodObject<any>)._def.shape();
      const overrideInner = (overrideValue as z.ZodObject<any>)._def.shape();
      result[key] = z.object(deepMergeShapes(baseInner, overrideInner, priority));
    } else if (baseValue && priority === 'base-wins') {
      // keep base
    } else {
      result[key] = overrideValue; // field wins or new key
    }
  }

  return result;
}

// =============================================================================
// Internal: Conditional refinement
// =============================================================================

/**
 * Builds a superRefine callback that evaluates conditional visibility,
 * disabled state, and required state at validation time — mirroring the
 * same logic used by useFieldState in the UI.
 */
export function buildConditionalRefinement(
  fields: FormField[],
  /** A schema passes true: the value it returns is what gets submitted, so form-only flags leave it. */
  { stripFlags = false }: { stripFlags?: boolean } = {},
) {
  const conditionalFields = fields.filter(
    f => hasConditions(f) || (f.type === 'text-input' && f.machineRegistration),
  );

  if (conditionalFields.length === 0) return null;

  const flagKeys = fields.flatMap(f =>
    f.type === 'text-input' && f.machineRegistration
      ? [machinePartialKey(f.name), machineLockKey(f.name)]
      : [],
  );

  const check = (data: Record<string, unknown>, ctx: z.RefinementCtx) => {
    // The form-only half-typed flags (the quantity-lock flags are read by `disableWhen` below).
    const partial = new Set<string>();
    for (const field of conditionalFields) {
      if (field.type !== 'text-input' || !field.machineRegistration) continue;
      if (data[machinePartialKey(field.name)] === true) partial.add(field.name);
    }

    for (const field of conditionalFields) {
      // 1. Evaluate visibility (same logic as useFieldState)
      let isVisible = true;
      if (field.showWhen) {
        isVisible = evaluateConditions(field.showWhen, data, '');
      } else if (field.hideWhen) {
        isVisible = !evaluateConditions(field.hideWhen, data, '');
      }

      // 2. Evaluate disabled state
      let isDisabled = field.disabled ?? false;
      if (!isDisabled && field.disableWhen) {
        isDisabled = evaluateConditions(field.disableWhen, data, '');
      } else if (isDisabled && field.enableWhen) {
        isDisabled = !evaluateConditions(field.enableWhen, data, '');
      }

      // 3. Skip validation for hidden or disabled fields
      if (!isVisible || isDisabled) continue;

      // A half-typed registration number is refused, not saved as blank. An empty one is left to
      // `required`; an older format never sets the flag.
      if (field.type === 'text-input' && field.machineRegistration && partial.has(field.name)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: field.name.split('.'),
          message: vmsg('machineIncomplete'),
        });
        continue;
      }

      // 4. Evaluate conditional required
      let isRequired = field.required ?? false;
      if (field.requiredWhen) {
        isRequired = evaluateConditions(field.requiredWhen, data, '');
      }

      // 5. Enforce required — resolve dotted paths
      if (isRequired) {
        const value = getNestedValue(data, field.name);
        const isNumberField = field.type === 'number-input';
        if (value == null || value === '' || (isNumberField && value === 0 && !field.allowZero)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: field.name.split('.'),
            message: vmsg('required'),
          });
        }
      }
    }
  };

  // A schema then drops the form-only flags from the parsed object, which is the value the form
  // submits (a flag must never reach an API). It is a new object per parse. A caller that runs this
  // on the live form values keeps them: it must not delete from those.
  return (data: Record<string, unknown>, ctx: z.RefinementCtx) => {
    check(data, ctx);
    if (stripFlags) for (const key of flagKeys) delete data[key];
  };
}

// =============================================================================
// Internal: Schema unwrapping
// =============================================================================

/**
 * Unwraps ZodEffects to get the inner ZodObject.
 * Returns the schema as-is if it's already a ZodObject.
 */
function unwrapEffects(schema: z.ZodTypeAny): z.ZodObject<any> {
  let current = schema;
  while (current._def?.typeName === 'ZodEffects') {
    current = current._def.schema;
  }
  return current as z.ZodObject<any>;
}

// =============================================================================
// Public API
// =============================================================================

/**
 * Merge two Zod schemas (base + field-generated) into a single ZodObject.
 *
 * Unwraps ZodEffects from both inputs. Performs deep merge — if both base
 * and field have a ZodObject at the same key, their shapes are recursively merged.
 * Does NOT re-apply refinements — use `buildFormSchema` for that.
 *
 * @param priority - 'field-wins' (default): field schema overwrites base on overlap.
 *                   'base-wins': base schema kept on overlap.
 */
export function mergeSchemas(
  baseSchema: z.ZodObject<any> | z.ZodEffects<any>,
  fieldSchema: z.ZodObject<any> | z.ZodEffects<any>,
  options?: MergeSchemaOptions,
): z.ZodObject<any> {
  const priority = options?.priority ?? 'field-wins';

  const baseObj = unwrapEffects(baseSchema);
  const fieldObj = unwrapEffects(fieldSchema);

  const baseShape = baseObj._def.shape() as Record<string, z.ZodTypeAny>;
  const fieldShape = fieldObj._def.shape() as Record<string, z.ZodTypeAny>;

  return z.object(deepMergeShapes(baseShape, fieldShape, priority));
}

/**
 * Convenience function: build a schema from fields, optionally merge with a
 * base schema, and attach conditional superRefine if needed.
 *
 * @example
 * ```ts
 * const schema = buildFormSchema(fields);
 * const schema = buildFormSchema(fields, existingZodSchema);
 * const schema = buildFormSchema(fields, existingZodSchema, { priority: 'base-wins' });
 * ```
 */
export function buildFormSchema(
  fields: FormField[],
  baseSchema?: z.ZodObject<any> | z.ZodEffects<any>,
  options?: MergeSchemaOptions,
): z.ZodObject<any> | z.ZodEffects<z.ZodObject<any>> {
  // 1. Build field schema using nested shape builder
  const fieldShape = buildNestedShape(fields);
  const fieldObj = z.object(fieldShape);

  // 2. Merge if base schema provided (deep merge)
  const merged = baseSchema ? mergeSchemas(baseSchema, fieldObj, options) : fieldObj;

  // 3. Attach conditional refinement if needed
  const refinement = buildConditionalRefinement(fields, { stripFlags: true });
  if (refinement) {
    return merged.superRefine(refinement);
  }

  return merged;
}

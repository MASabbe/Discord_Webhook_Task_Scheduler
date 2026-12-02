import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

const MAX_PAYLOAD_BYTES = 100 * 1024;
const MAX_CONTENT_LENGTH = 2000;
const MAX_USERNAME_LENGTH = 80;
const MAX_EMBEDS = 10;
const MAX_EMBED_TITLE = 256;
const MAX_EMBED_DESCRIPTION = 4096;
const MAX_EMBED_FIELDS = 25;
const MAX_EMBED_FIELD_NAME = 256;
const MAX_EMBED_FIELD_VALUE = 1024;
const MAX_EMBED_FOOTER_TEXT = 2048;
const MAX_EMBED_AUTHOR_NAME = 256;
const MAX_EMBED_COMBINED_TEXT = 6000;
const MAX_EMBED_COLOR = 16777215;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Pure Discord Webhook API payload validator enforcing Section 9 rules.
 * Returns an array of precise validation error messages (empty if valid).
 */
export function validateDiscordPayload(payload: unknown): string[] {
  const errors: string[] = [];

  if (!isPlainObject(payload)) {
    return ['payload must be a JSON object'];
  }

  let serialized: string;
  try {
    serialized = JSON.stringify(payload);
  } catch {
    return ['payload must be JSON serializable'];
  }

  if (Buffer.byteLength(serialized, 'utf8') > MAX_PAYLOAD_BYTES) {
    errors.push(`payload size must not exceed ${MAX_PAYLOAD_BYTES} bytes (100 KB)`);
  }

  const { content, username, embeds } = payload;

  let hasContent = false;
  if (content !== undefined && content !== null) {
    if (typeof content !== 'string') {
      errors.push('payload.content must be a string');
    } else {
      if (content.length > MAX_CONTENT_LENGTH) {
        errors.push(`payload.content must not exceed ${MAX_CONTENT_LENGTH} characters`);
      }
      if (content.trim().length > 0) {
        hasContent = true;
      }
    }
  }

  if (username !== undefined && username !== null) {
    if (typeof username !== 'string') {
      errors.push('payload.username must be a string');
    } else if (username.length > MAX_USERNAME_LENGTH) {
      errors.push(`payload.username must not exceed ${MAX_USERNAME_LENGTH} characters`);
    }
  }

  let hasEmbeds = false;
  if (embeds !== undefined && embeds !== null) {
    if (!Array.isArray(embeds)) {
      errors.push('payload.embeds must be an array');
    } else {
      if (embeds.length > MAX_EMBEDS) {
        errors.push(`payload.embeds must contain at most ${MAX_EMBEDS} items`);
      }
      if (embeds.length > 0) {
        hasEmbeds = true;
      }

      let totalEmbedChars = 0;

      embeds.forEach((embed, index) => {
        const prefix = `payload.embeds[${index}]`;
        if (!isPlainObject(embed)) {
          errors.push(`${prefix} must be an object`);
          return;
        }

        if (embed.title !== undefined && embed.title !== null) {
          if (typeof embed.title !== 'string') {
            errors.push(`${prefix}.title must be a string`);
          } else {
            if (embed.title.length > MAX_EMBED_TITLE) {
              errors.push(`${prefix}.title must not exceed ${MAX_EMBED_TITLE} characters`);
            }
            totalEmbedChars += embed.title.length;
          }
        }

        if (embed.description !== undefined && embed.description !== null) {
          if (typeof embed.description !== 'string') {
            errors.push(`${prefix}.description must be a string`);
          } else {
            if (embed.description.length > MAX_EMBED_DESCRIPTION) {
              errors.push(
                `${prefix}.description must not exceed ${MAX_EMBED_DESCRIPTION} characters`,
              );
            }
            totalEmbedChars += embed.description.length;
          }
        }

        if (embed.color !== undefined && embed.color !== null) {
          if (
            typeof embed.color !== 'number' ||
            !Number.isInteger(embed.color) ||
            embed.color < 0 ||
            embed.color > MAX_EMBED_COLOR
          ) {
            errors.push(`${prefix}.color must be an integer between 0 and ${MAX_EMBED_COLOR}`);
          }
        }

        if (embed.footer !== undefined && embed.footer !== null) {
          if (!isPlainObject(embed.footer)) {
            errors.push(`${prefix}.footer must be an object`);
          } else if (embed.footer.text !== undefined && embed.footer.text !== null) {
            if (typeof embed.footer.text !== 'string') {
              errors.push(`${prefix}.footer.text must be a string`);
            } else {
              if (embed.footer.text.length > MAX_EMBED_FOOTER_TEXT) {
                errors.push(
                  `${prefix}.footer.text must not exceed ${MAX_EMBED_FOOTER_TEXT} characters`,
                );
              }
              totalEmbedChars += embed.footer.text.length;
            }
          }
        }

        if (embed.author !== undefined && embed.author !== null) {
          if (!isPlainObject(embed.author)) {
            errors.push(`${prefix}.author must be an object`);
          } else if (embed.author.name !== undefined && embed.author.name !== null) {
            if (typeof embed.author.name !== 'string') {
              errors.push(`${prefix}.author.name must be a string`);
            } else {
              if (embed.author.name.length > MAX_EMBED_AUTHOR_NAME) {
                errors.push(
                  `${prefix}.author.name must not exceed ${MAX_EMBED_AUTHOR_NAME} characters`,
                );
              }
              totalEmbedChars += embed.author.name.length;
            }
          }
        }

        if (embed.fields !== undefined && embed.fields !== null) {
          if (!Array.isArray(embed.fields)) {
            errors.push(`${prefix}.fields must be an array`);
          } else {
            if (embed.fields.length > MAX_EMBED_FIELDS) {
              errors.push(`${prefix}.fields must contain at most ${MAX_EMBED_FIELDS} items`);
            }

            embed.fields.forEach((field, fieldIndex) => {
              const fieldPrefix = `${prefix}.fields[${fieldIndex}]`;
              if (!isPlainObject(field)) {
                errors.push(`${fieldPrefix} must be an object`);
                return;
              }

              if (typeof field.name !== 'string' || field.name.trim().length === 0) {
                errors.push(`${fieldPrefix}.name must be a non-empty string`);
              } else {
                if (field.name.length > MAX_EMBED_FIELD_NAME) {
                  errors.push(
                    `${fieldPrefix}.name must not exceed ${MAX_EMBED_FIELD_NAME} characters`,
                  );
                }
                totalEmbedChars += field.name.length;
              }

              if (typeof field.value !== 'string' || field.value.trim().length === 0) {
                errors.push(`${fieldPrefix}.value must be a non-empty string`);
              } else {
                if (field.value.length > MAX_EMBED_FIELD_VALUE) {
                  errors.push(
                    `${fieldPrefix}.value must not exceed ${MAX_EMBED_FIELD_VALUE} characters`,
                  );
                }
                totalEmbedChars += field.value.length;
              }
            });
          }
        }
      });

      if (totalEmbedChars > MAX_EMBED_COMBINED_TEXT) {
        errors.push(
          `combined text across all embeds must not exceed ${MAX_EMBED_COMBINED_TEXT} characters`,
        );
      }
    }
  }

  if (!hasContent && !hasEmbeds) {
    errors.push('payload must include at least one of non-empty "content" or non-empty "embeds"');
  }

  return errors;
}

@ValidatorConstraint({ name: 'isDiscordPayload', async: false })
export class DiscordPayloadConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return validateDiscordPayload(value).length === 0;
  }

  defaultMessage(args: ValidationArguments): string {
    const errors = validateDiscordPayload(args.value);
    return errors.length > 0 ? errors.join('; ') : 'payload is not a valid Discord webhook payload';
  }
}

export function IsDiscordPayload(validationOptions?: ValidationOptions): PropertyDecorator {
  return (object: object, propertyName: string | symbol) => {
    registerDecorator({
      target: object.constructor,
      propertyName: String(propertyName),
      options: validationOptions,
      constraints: [],
      validator: DiscordPayloadConstraint,
    });
  };
}

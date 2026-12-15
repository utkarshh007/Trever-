import { sanitizeInput, containsXSSPayload } from './security';

export interface InquiryFormData {
  fullName: string;
  email: string;
  companyName?: string;
  phone?: string;
  projectDescription: string;
  selectedServices: string[];
  budgetTier?: string;
}

export interface ValidationErrors {
  fullName?: string;
  email?: string;
  projectDescription?: string;
  selectedServices?: string;
  phone?: string;
  companyName?: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationErrors;
  sanitizedData: InquiryFormData;
}

export const INQUIRY_FIELD_LIMITS = {
  fullNameMin: 2,
  fullNameMax: 100,
  emailMax: 254,
  companyNameMax: 100,
  phoneMin: 7,
  phoneMax: 30,
  projectDescriptionMin: 10,
  projectDescriptionMax: 2000,
} as const;

/**
 * Validates email according to RFC 5321 length limits (max 254 chars) and requires
 * a valid domain and alphabetic TLD (2-63 chars). Blocks control characters and HTML brackets.
 */
export function validateEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  if (email.length > INQUIRY_FIELD_LIMITS.emailMax) return false;
  if (/[\r\n\x00-\x1F\x7F<>]/.test(email)) return false;
  const trimmed = email.trim();
  if (trimmed.length > INQUIRY_FIELD_LIMITS.emailMax || trimmed.length < 5) return false;

  // Guarded against ReDoS and consecutive dots; requires domain + alphabetic TLD
  const re =
    /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*\.[a-zA-Z]{2,63}$/;
  return re.test(trimmed);
}

/**
 * Validates name with minimum 2 characters, maximum 100 characters.
 * Rejects pure symbol strings, script injections, and unprintable characters.
 */
export function validateName(name: string): boolean {
  if (!name || typeof name !== 'string') return false;
  if (name.length > INQUIRY_FIELD_LIMITS.fullNameMax) return false;
  const trimmed = name.trim();
  if (
    trimmed.length < INQUIRY_FIELD_LIMITS.fullNameMin ||
    trimmed.length > INQUIRY_FIELD_LIMITS.fullNameMax
  ) {
    return false;
  }
  if (containsXSSPayload(trimmed)) return false;
  // Must contain at least one unicode letter or alphanumeric character
  return /[\p{L}\p{N}]/u.test(trimmed);
}

/**
 * Validates optional phone number format (between 7 and 30 characters when provided).
 */
export function validatePhone(phone?: string): boolean {
  if (!phone || phone.trim() === '') return true; // Optional field
  if (phone.length > INQUIRY_FIELD_LIMITS.phoneMax) return false;
  const trimmed = phone.trim();
  if (
    trimmed.length < INQUIRY_FIELD_LIMITS.phoneMin ||
    trimmed.length > INQUIRY_FIELD_LIMITS.phoneMax
  ) {
    return false;
  }
  const re = /^[\d\+\-\(\)\s.]{7,30}$/;
  return re.test(trimmed);
}

/**
 * Full inquiry form validator with deep security sanitization and XSS neutralization.
 */
export function validateInquiryForm(data: InquiryFormData): ValidationResult {
  const errors: ValidationErrors = {};

  const sanitizedFullName = sanitizeInput(data.fullName, INQUIRY_FIELD_LIMITS.fullNameMax);
  const sanitizedEmail = sanitizeInput(data.email, INQUIRY_FIELD_LIMITS.emailMax);
  const sanitizedCompanyName = data.companyName
    ? sanitizeInput(data.companyName, INQUIRY_FIELD_LIMITS.companyNameMax)
    : '';
  const sanitizedPhone = data.phone
    ? sanitizeInput(data.phone, INQUIRY_FIELD_LIMITS.phoneMax)
    : '';
  const sanitizedProjectDescription = sanitizeInput(
    data.projectDescription,
    INQUIRY_FIELD_LIMITS.projectDescriptionMax
  );

  // Validate Full Name
  if (!validateName(data.fullName)) {
    if (containsXSSPayload(data.fullName)) {
      errors.fullName = 'Security warning: Invalid characters or script tags detected.';
    } else {
      errors.fullName = 'Please enter a valid full name (2 to 100 characters).';
    }
  }

  // Validate Work Email
  if (!validateEmail(data.email)) {
    errors.email =
      'Please enter a valid work email with a domain and TLD (e.g., name@company.com).';
  }

  // Validate Company Name if provided
  if (data.companyName && data.companyName.trim() !== '') {
    if (containsXSSPayload(data.companyName)) {
      errors.companyName = 'Security warning: Invalid characters or script tags detected.';
    } else if (data.companyName.length > INQUIRY_FIELD_LIMITS.companyNameMax) {
      errors.companyName = `Company name must not exceed ${INQUIRY_FIELD_LIMITS.companyNameMax} characters.`;
    }
  }

  // Validate Project Brief
  if (
    !data.projectDescription ||
    data.projectDescription.trim().length < INQUIRY_FIELD_LIMITS.projectDescriptionMin
  ) {
    errors.projectDescription = 'Please describe your project or goal (minimum 10 characters).';
  } else if (data.projectDescription.length > INQUIRY_FIELD_LIMITS.projectDescriptionMax) {
    errors.projectDescription =
      'Project description exceeds maximum length of 2,000 characters.';
  } else if (containsXSSPayload(data.projectDescription)) {
    errors.projectDescription = 'Security warning: Script tags or unsafe HTML are not permitted.';
  }

  // Validate Selected Services
  const safeServices = Array.isArray(data.selectedServices)
    ? data.selectedServices.filter(s => typeof s === 'string' && s.length > 0 && s.length < 60)
    : [];

  if (safeServices.length === 0) {
    errors.selectedServices = 'Please select at least one core service area.';
  }

  // Validate Telephone if provided
  if (data.phone && data.phone.trim() !== '') {
    if (!validatePhone(data.phone)) {
      errors.phone =
        'Please enter a valid telephone number (7 to 30 characters, e.g. +1 555-019-2834).';
    }
  }

  const sanitizedData: InquiryFormData = {
    fullName: sanitizedFullName,
    email: sanitizedEmail,
    companyName: sanitizedCompanyName,
    phone: sanitizedPhone,
    projectDescription: sanitizedProjectDescription,
    selectedServices: safeServices,
    budgetTier: data.budgetTier ? sanitizeInput(data.budgetTier, 40) : undefined,
  };

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitizedData,
  };
}

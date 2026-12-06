/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/


import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/router";
import DateInput from "./DynaDateInput";
import { useSession } from "next-auth/react";
import TTArticle from "@/components/tiptap/TT_Article";
import TTArticleGallery from "@/components/tiptap/TT_ArticleGallery";
import TTSingleLine from "@/components/tiptap/TT_SingleLine";
import TTTitleLine from "@/components/tiptap/TT_TitleLine";
import TTPortfolio from "@/components/tiptap/TT_Portfolio";

const deprecatedPresetWarnings = new Set();

function warnDeprecatedPreset(presetName, replacementText, fieldName) {
  if (process.env.NODE_ENV === "production") {
    return;
  }

  const key = `${presetName}:${fieldName || "unknown"}`;
  if (deprecatedPresetWarnings.has(key)) {
    return;
  }

  deprecatedPresetWarnings.add(key);
  console.warn(
    `[DynaFormDB] Deprecated preset "${presetName}" used for field "${fieldName || "unknown"}". ${replacementText}`
  );
}

function getFieldName(field) {
  return field?.name || field?.Name || "";
}

function getFieldLabel(field) {
  return field?.label || field?.Label || getFieldName(field);
}

function isFieldRequired(field) {
  const explicit =
    field?.isRequired ??
    field?.IsRequired ??
    field?.required ??
    field?.Required;

  if (typeof explicit === "boolean") {
    return explicit;
  }

  if (typeof explicit === "number") {
    return explicit === 1;
  }

  if (typeof explicit === "string") {
    const normalized = explicit.trim().toLowerCase();
    if (["true", "1", "yes", "required"].includes(normalized)) {
      return true;
    }
    if (["false", "0", "no"].includes(normalized)) {
      return false;
    }
  }

  const validationValue = field?.validation || field?.Validation;
  if (typeof validationValue === "string") {
    const normalized = validationValue.toLowerCase();
    if (normalized.includes("required") || normalized.includes("validate_required")) {
      return true;
    }
  }

  return false;
}

function hasMeaningfulRichText(value) {
  if (value === null || value === undefined) {
    return false;
  }

  const text = String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  return text.length > 0;
}

function isValueMissing(field, value) {
  const normalizedType = String(field?.type || field?.Type || "text").trim().toLowerCase();

  if (normalizedType === "checkbox") {
    return value !== true;
  }

  if (normalizedType.startsWith("tiptap") || normalizedType === "textarea") {
    return !hasMeaningfulRichText(value);
  }

  if (value === null || value === undefined) {
    return true;
  }

  if (typeof value === "string") {
    return value.trim() === "";
  }

  return false;
}

/**
 * Dynamic Form component that renders form fields based on metadata
 * @param {Object} props - Component properties
 * @param {Object|Array} props.metadataProp - Form metadata configuration
 * @param {Object} props.formData - Initial form data values 
 * @param {string} props.request - Request type ("add" or "update")
 * @param {boolean} props.displayHeaders - Whether to display form headers
 * @returns {JSX.Element} - Rendered form component
 */
export default function DynaForm(props) {
  const router = useRouter();
  const { data: session } = useSession();

  const getSafeClassName = (fieldClassName, fallbackClassName) => {
    const rawClassName = String(fieldClassName || "").trim();
    if (!rawClassName || rawClassName.toLowerCase().startsWith("styles.")) {
      return fallbackClassName;
    }

    return rawClassName;
  };

  const getNumericOrder = (field) => {
    const rawOrder =
      field?.fieldOrder ??
      field?.FieldOrder ??
      field?.sortOrder ??
      field?.SortOrder ??
      field?.displayOrder ??
      field?.DisplayOrder ??
      field?.order ??
      field?.Order;

    const parsed = Number(rawOrder);
    return Number.isFinite(parsed) ? parsed : null;
  };
  
  // Unwrap the metadata object. If props.metadataProp is an array, take the first element.
  const metadata = useMemo(() => {
    const rawMetadata = props.metadataProp || {};

    if (Array.isArray(rawMetadata)) {
      return rawMetadata[0] || null;
    }

    // Some callers accidentally spread an array into an object, producing a "0" key.
    if (rawMetadata && typeof rawMetadata === "object" && rawMetadata[0] && !rawMetadata.forms_Fields) {
      return {
        ...rawMetadata[0],
        APIURL: rawMetadata.APIURL || rawMetadata[0].APIURL,
        APIURLpostfix: rawMetadata.APIURLpostfix || rawMetadata[0].APIURLpostfix,
        apiurlpostfix: rawMetadata.apiurlpostfix || rawMetadata[0].apiurlpostfix,
        apiurLpostfix: rawMetadata.apiurLpostfix || rawMetadata[0].apiurLpostfix,
        FromURL: rawMetadata.FromURL || rawMetadata[0].FromURL,
        redirectURL: rawMetadata.redirectURL || rawMetadata[0].redirectURL,
      };
    }
      
    return rawMetadata;
  }, [props.metadataProp]);

  const browserInfo = useMemo(() => {
    if (typeof window === 'undefined') {
      return null;
    }

    return {
      userAgent: window.navigator.userAgent,
      language: window.navigator.language,
      doNotTrack: window.navigator.doNotTrack,
      cookiesEnabled: window.navigator.cookieEnabled,
      platform: window.navigator.platform,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      referrer: document.referrer || null,
      urlPath: window.location.pathname,
      formAccessTime: new Date().toISOString(),
    };
  }, []);

  const endpoint = useMemo(() => {
    if (metadata.APIURL) {
      return metadata.APIURL;
    }

    if (metadata.apiurlpostfix || metadata.APIURLpostfix || metadata.apiurLpostfix) {
      const baseUrl = '/api/';
      const postfix = metadata.apiurlpostfix || metadata.APIURLpostfix || metadata.apiurLpostfix || "";
      const separator = baseUrl.endsWith('/') || postfix.startsWith('/') ? '' : '/';

      return `${baseUrl}${separator}${postfix}`;
    }

    return "";
  }, [metadata.APIURL, metadata.APIURLpostfix, metadata.apiurlpostfix, metadata.apiurLpostfix]);

  const rawRequestType = String(props.request || metadata.requestType || metadata.RequestType || "add").trim().toLowerCase();
  const effectiveRequestType =
    rawRequestType.includes("update")
      ? "update"
      : rawRequestType.includes("delete")
        ? "delete"
        : "add";

  const requestMethod = useMemo(() => {
    const requestMap = {
      add: "POST",
      update: "PUT",
      delete: "DELETE"
    };

    return requestMap[effectiveRequestType] || "POST";
  }, [effectiveRequestType]);

  const orderedFields = useMemo(() => {
    const fields = Array.isArray(metadata?.forms_Fields) ? metadata.forms_Fields : [];

    return fields
      .map((field, index) => ({ field, index }))
      .sort((a, b) => {
        const orderA = getNumericOrder(a.field);
        const orderB = getNumericOrder(b.field);
        const hasOrderA = orderA !== null;
        const hasOrderB = orderB !== null;

        // Keep unordered fields first (common for system fields like path).
        if (hasOrderA !== hasOrderB) {
          return hasOrderA ? 1 : -1;
        }

        if (hasOrderA && hasOrderB && orderA !== orderB) {
          return orderA - orderB;
        }

        const idA = Number(a.field?.forms_FieldID);
        const idB = Number(b.field?.forms_FieldID);
        if (Number.isFinite(idA) && Number.isFinite(idB) && idA !== idB) {
          return idA - idB;
        }

        return a.index - b.index;
      })
      .map((entry) => entry.field);
  }, [metadata]);
  
  // Form state - clone initial data to avoid direct prop mutation
  const [formValues, setFormValues] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  // Initialize form data from props
  useEffect(() => {
    // Create form state with hidden field defaults
    const initialValues = { ...props.formData };
    
    // Add hidden field values
    if (orderedFields.length > 0) {
      orderedFields.forEach(field => {
        if (field.hidden && field.name) {
          initialValues[field.name] = 
            props.formData?.[field.name] !== undefined 
              ? props.formData[field.name] 
              : (field.defaultValue || "");
        }
      });
    }
    
    const frameId = window.requestAnimationFrame(() => {
      setFormValues(initialValues);
    });
    
    // Debug output immediately on load - not waiting for form submission
    if (process.env.NODE_ENV === 'development') {
      console.group("🔍 DynaFormDB Debug Info - Initial Load");
      console.log("Form Metadata:", metadata);
      console.log("Form Initial Values:", initialValues);
      console.log("API Endpoint:", metadata.APIURL || `/api/${metadata.APIURLpostfix || metadata.apiurLpostfix || ''}`);
      console.log("Request Type:", effectiveRequestType);
      console.log("Session Data:", session);
      console.groupEnd();
    }
    return () => window.cancelAnimationFrame(frameId);
  }, [effectiveRequestType, endpoint, metadata, orderedFields, props.formData, session]);

    /**
        * Handles input field changes and updates form state
        * @param {string} fieldName - Name of the field
        * @param {string|number|boolean} value - New value
        */
    const handleFieldChange = (fieldName, value) => {
        // 1. Apply the immediate manual change
        let updatedValues = {
            ...formValues,
            [fieldName]: value
        };

        // 2. Clear out the localized business rules engine and fire an external listener hook instead
        if (props.onStateValueChange) {
            // Pass the updated dictionary and the ordered schema fields to the parent page handler
            updatedValues = props.onStateValueChange(updatedValues, orderedFields);
        }

        // 3. Commit everything to the React view model state simultaneously
        setFormValues(updatedValues);

        if (process.env.NEXT_PUBLIC_DEBUG === "true") {
            console.log(`Field changed: ${fieldName} = ${value}`);
        }
    };

  /**
   * Validates form data before submission
   * @returns {boolean} - Whether the form is valid
   */
  const validateForm = () => {
    const fields = Array.isArray(orderedFields) ? orderedFields : [];

    for (const field of fields) {
      if (field.hidden === true || field.Hidden === true) {
        continue;
      }

      if (field.disabled === true || field.Disabled === true) {
        continue;
      }

      if (!isFieldRequired(field)) {
        continue;
      }

      const fieldName = getFieldName(field);
      const fieldValue = formValues[fieldName];

      if (isValueMissing(field, fieldValue)) {
        const fieldLabel = getFieldLabel(field) || fieldName || "This field";
        setFormError(`${fieldLabel} is required.`);
        return false;
      }
    }

    setFormError(null);
    return true;
  };

  /**
   * Handles form submission.
   * @param {Object} e - The event object.
   */
  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Don't submit multiple times
    if (isSubmitting) return;
    
    // Validate form
    if (!validateForm()) return;
    
    if (!endpoint) {
      setFormError("Missing API endpoint configuration");
      console.error("Form submission failed: No endpoint configured", { 
        metadata,
        APIURL: metadata.APIURL,
        apiurlpostfix: metadata.apiurlpostfix,
        APIURLpostfix: metadata.APIURLpostfix
      });
      return;
    }
    
    // Prepare submission data with user/session info
    const submissionData = {
      ...formValues,
      // Add user data if available, otherwise use browser info
      _submissionMetadata: {
        timestamp: new Date().toISOString(),
        // If we have session data, include authenticated user info
        ...(session?.user && {
          user: {
            id: session.user.id || session.user.sub || null,
            name: session.user.name || null,
            email: session.user.email || null,
            image: session.user.image || null,
          }
        }),
        // For anonymous users, add browser fingerprinting data
        ...(!session && {
          anonymous: true,
          browser: browserInfo || { 
            userAgent: typeof window !== 'undefined' ? window.navigator.userAgent : null 
          }
        })
      }
    };
    
    // Debug info in console at submission time
    if (process.env.NODE_ENV === 'development') {
      console.group("🚀 DynaFormDB Submission");
      console.log("API URL:", endpoint);
      console.log("Method:", requestMethod);
      console.log("Form Data:", submissionData);
      console.groupEnd();
    }
    
    setIsSubmitting(true);
    setFormError(null);
    
    try {
      // Security best practices:
      // 1. Always validate data on server-side too
      // 2. Use CSRF protection (handled by framework)
      // 3. Sanitize inputs after validation
      
      const payload = props.prepareSubmission ? props.prepareSubmission(submissionData) : submissionData;
      const response = await fetch(endpoint, {
        method: requestMethod,
        headers: {
          "Content-Type": "application/json",
          // Add CSRF token if available
          ...(window.csrfToken && { "X-CSRF-Token": window.csrfToken }),
          // Add session token if available
          ...(session?.accessToken && { "Authorization": `Bearer ${session.accessToken}` }),
        },
        credentials: "include", // Include cookies for auth sessions
        body: JSON.stringify(payload),
      });
      
      const responseData = await response.json().catch(() => ({}));
      
      if (!response.ok) {
        const errorMsg = responseData?.title || responseData?.message || responseData?.error || responseData?.errors || JSON.stringify(responseData) || `Server responded with ${response.status}`;
        throw new Error(errorMsg);
      }
      
      // Debug successful submission in console
      if (process.env.NODE_ENV === 'development') {
        console.group("✅ DynaFormDB Success");
        console.log("Response:", responseData);
        console.log("Redirect URL:", metadata.redirectURL);
        console.groupEnd();
      }
      
      // Call post-submit hook if provided (e.g. to save related data with the new entity ID)
      if (props.onPostSubmit) {
        try {
          await props.onPostSubmit(responseData);
        } catch (postSubmitErr) {
          console.error("onPostSubmit hook error:", postSubmitErr);
        }
      }

      // Successful submission - redirect
      if (metadata.redirectURL) {
        router.push(metadata.redirectURL);
      } else {
        // If no redirect URL specified, show success message
        setFormError(null);
        alert("Form submitted successfully!");
      }
    } catch (error) {
      console.error("Error during form submission:", error);
      setFormError(`Submission failed: ${error.message}`);
      
      // Debug error in console
      if (process.env.NODE_ENV === 'development') {
        console.group("❌ DynaFormDB Error");
        console.error("Error:", error);
        console.error("API URL:", endpoint);
        console.error("Form Data:", submissionData);
        console.groupEnd();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  /**
   * Renders a form field based on its type and configuration
   * @param {Object} field - Field configuration
   * @param {number} index - Field index 
   * @returns {JSX.Element} - Rendered field
   */
  const renderField = (field, index) => {
    const normalizedType = String(field?.type || "text").trim().toLowerCase();
    const normalizedName = String(field?.name || "").trim().toLowerCase();
    const normalizedLabel = String(field?.label || field?.Label || "").trim().toLowerCase();
    const heightValue = Number(field?.height ?? field?.Height);

    const isLongContentField =
      normalizedName === "body" ||
      normalizedName === "content" ||
      normalizedLabel === "content" ||
      heightValue >= 10;

    const isFullPanelEditor =
      normalizedType === "tiptap_article" ||
      normalizedType === "tiptap_article_gallery" ||
      normalizedType === "tiptap_long" ||
      normalizedType === "tiptap_longform" ||
      normalizedType === "tiptap_content" ||
      normalizedType === "tiptap_body" ||
      normalizedType === "tiptap_portfolio";

    const isWideField =
      isFullPanelEditor ||
      isLongContentField ||
      normalizedType === "textarea" ||
      normalizedName === "formbody" ||
      normalizedName === "description";
    const fieldColumnClass = isWideField ? "md:col-span-2 xl:col-span-3" : "md:col-span-1";

    // Skip rendering hidden fields (they're already in the form state)
    if (field.hidden === true || field.Hidden === true) {
      return null;
    }
    
    // Get the current value from form state or default
    // IMPORTANT FIX: Ensure we NEVER pass null or undefined to controlled inputs
    // React expects consistent input types throughout component lifecycle
    let currentValue = formValues[field.name] !== undefined ? formValues[field.name] : "";
    
    // For checkboxes, make sure the value is boolean
    if (normalizedType === "checkbox") {
      currentValue = Boolean(currentValue === true || currentValue === "true");
    } 
    // For all other inputs, ensure we have a string (or empty string)
    else if (currentValue === null || currentValue === undefined) {
      currentValue = "";
    } 
    // If we have a non-string value that's not null/undefined, convert to string
    else if (typeof currentValue !== "string" && typeof currentValue !== "boolean") {
      currentValue = String(currentValue);
    }
    
    // Check if field is read-only - handle both casing variations
    // We're explicitly checking for false to override any database settings
    const isReadOnly = props.overrideReadOnly === false &&
      (field.isReadOnly === true || field.IsReadOnly === true);
    
    const isRequired = isFieldRequired(field);
    
    // Debug field properties in development mode
    if (process.env.NODE_ENV === 'development' && process.env.DEBUG_FORMS === 'true') {
      console.log(`Field "${field.name}":`, {
        value: currentValue,
        valueType: typeof currentValue,
        isReadOnly: isReadOnly,
        disabled: field.disabled === true || field.Disabled === true,
        hidden: field.hidden === true || field.Hidden === true
      });
    }
    
    // For date-type fields, use the DateInput component
    if (normalizedType === "date" || normalizedType === "datetime" || normalizedType === "datetime-local") {
      return (
        <div key={index} className={`form-control ${fieldColumnClass}`}>
          <label className="label" htmlFor={`field-${field.name}`}>
            <span className="label-text">
              {field.label || field.Label || field.name}
            </span>
            <div className="flex gap-2">
              {isReadOnly && <span className="label-text-alt text-secondary">Read Only</span>}
            </div>
          </label>
          <DateInput
            name={field.name}
            id={`field-${field.name}`}
            value={currentValue || ""} // Never pass null/undefined 
            onChange={(e) => {
                const val = e && e.target ? e.target.value : e;
                handleFieldChange(field.name, val);
            }}
            label={field.label || field.Label || field.name}
            placeholder={field.placeholder || field.Placeholder || ""}
            required={isRequired}
            disabled={field.disabled === true || field.Disabled === true}
            readOnly={isReadOnly}
            includeTime={normalizedType !== "date"}
            className={getSafeClassName(field.className || field.ClassName, "input input-bordered w-full")}
          />
        </div>
      );
    }
    
    // Apply read-only styles to class name
    const baseClassName = getSafeClassName(field.className || field.ClassName, "input input-bordered w-full");
    const className = isReadOnly 
      ? `${baseClassName} bg-base-300 cursor-not-allowed` 
      : baseClassName;
    
    // Shared attributes for all field types
    const sharedAttributes = {
      id: `field-${field.name}`,
      name: field.name,
      className,
      placeholder: field.placeholder || field.Placeholder || "",
      required: isRequired,
      readOnly: isReadOnly,
      disabled: field.disabled === true || field.Disabled === true,
      // For non-checkbox inputs, ensure we always have a string value
      ...(normalizedType !== "checkbox" && { value: currentValue }),
      "aria-readonly": isReadOnly ? "true" : "false",
      onChange: (e) => handleFieldChange(field.name, 
        normalizedType === "checkbox" ? e.target.checked : e.target.value)
    };
    
    // Add field constraint attributes from DB model
    if (field.minlength) sharedAttributes.minLength = field.minlength;
    if (field.maxlength) sharedAttributes.maxLength = field.maxlength;
    if (field.min !== undefined) sharedAttributes.min = field.min;
    if (field.max !== undefined) sharedAttributes.max = field.max;
    if (field.autofocus === true || field.Autofocus === true) sharedAttributes.autoFocus = true;
    if (field.autocomplete !== undefined || field.Autocomplete !== undefined) {
      sharedAttributes.autoComplete = (field.autocomplete || field.Autocomplete) ? "on" : "off";
    }
      
    return (
      <div key={index} className={`form-control ${fieldColumnClass}`}>
        <label className="label" htmlFor={`field-${field.name}`}>
          <span className="label-text">
            {field.label || field.Label || field.name}
          </span>
          <div className="flex gap-2">
            {isReadOnly && <span className="label-text-alt text-secondary">Read Only</span>}
          </div>
        </label>
        
        {(() => {           
        const uploadContext = {
            userID: session?.user?.id || "anonymous",
            category: metadata.imageCategory, // Dynamic based on form type: 'blogs', 'events', 'profile'
            entityID: metadata.entityId || "new",
          container: metadata.imageContainer,
          startPrefix: metadata.imageStartPrefix,
          targetPrefix: metadata.imageTargetPrefix,
          postfix: "" // Default empty, can be set to "-thumbnail" if needed
            }; 
                
          switch (normalizedType) {
            case "textarea":
              if (isLongContentField) {
                return (
                  <TTArticleGallery
                    value={currentValue}
                    onChange={(html) => handleFieldChange(field.name, html)}
                    onSubmit={() => { }}
                    onCancel={() => { }}
                    minHeight={field.height || field.Height}
                    uploadContext={uploadContext}
                  />
                );
              }

              return (
                <textarea
                  {...sharedAttributes}
                  // Ensure textarea value is never null/undefined
                  value={currentValue}
                  className={isReadOnly ? `textarea textarea-bordered w-full bg-base-300 cursor-not-allowed` : "textarea textarea-bordered w-full"}
                  rows={field.height || field.Height || 3}
                  cols={field.width || field.Width || 20}
                />
              );
              
            case "select":
                let parsedOptions = [];
                try {
                    if (field.options) { // Note: Check if 'O' is capital based on your C# Model
                        parsedOptions = typeof field.options === 'string'
                            ? JSON.parse(field.options)
                            : field.options;
                    }
                } catch (e) {
                    console.error("Error parsing select options for " + field.name, e);
                  }                  
              return (
                <select
                  {...sharedAttributes}
                  value={currentValue}
                  className={isReadOnly ? `select select-bordered w-full bg-base-300 cursor-not-allowed` : "select select-bordered w-full"}
                  >
                    <option value="">{field.Placeholder || "Select..."}</option>
                    {parsedOptions.length > 0 ? (
                        parsedOptions.map((option, idx) => (
                            <option key={idx} value={option.value}>
                                {option.label || option.value}
                            </option>
                        ))
                    ) : (
                        <option value="">No options available</option>
                    )}
                </select>
              );
              
            case "checkbox":
              return (
                <input
                  {...sharedAttributes}
                  type="checkbox"
                  checked={currentValue}
                  required={isRequired}
                  className={isReadOnly ? `checkbox bg-base-300 cursor-not-allowed` : "checkbox"}
                />
              );

              case "tiptap_article":
                  return (
                    <TTArticle
                        value={currentValue}
                        onChange={(html) => handleFieldChange(field.name, html)}
                        onSubmit={() => { }}
                        onCancel={() => { }}
                        minHeight={field.height || field.Height}
                        uploadContext={uploadContext}
                    />
                  );

              case "tiptap_article_gallery":
                  return (
                    <TTArticleGallery
                        value={currentValue}
                        onChange={(html) => handleFieldChange(field.name, html)}
                        onSubmit={() => { }}
                        onCancel={() => { }}
                        minHeight={field.height || field.Height}
                        uploadContext={uploadContext}
                    />
                  );

              case "tiptap_long":
              case "tiptap_longform":
              case "tiptap_content":
              case "tiptap_body":
                  return (
                    <TTArticleGallery
                        value={currentValue}
                        onChange={(html) => handleFieldChange(field.name, html)}
                        onSubmit={() => { }}
                        onCancel={() => { }}
                        minHeight={field.height || field.Height}
                        uploadContext={uploadContext}
                    />
                  );

              case "tiptap_single":
                  return (
                      <TTSingleLine value={currentValue} onChange={(html) => handleFieldChange(field.name, html)} uploadContext={uploadContext} />
                  );

              case "tiptap_title":
                  // Deprecated: keep this alias for backward compatibility with existing DB metadata.
                  // Prefer explicit heading presets: tiptap_h1, tiptap_h2, tiptap_h3.
                  warnDeprecatedPreset("tiptap_title", "Use tiptap_h2 (or tiptap_h1/tiptap_h3 as needed).", field.name);
                  return (
                    <TTTitleLine value={currentValue} onChange={(html) => handleFieldChange(field.name, html)} headingLevel={2} uploadContext={uploadContext} />
                  );

                case "tiptap_h1":
                  return (
                    <TTTitleLine value={currentValue} onChange={(html) => handleFieldChange(field.name, html)} headingLevel={1} uploadContext={uploadContext} />
                  );

                case "tiptap_h2":
                  return (
                    <TTTitleLine value={currentValue} onChange={(html) => handleFieldChange(field.name, html)} headingLevel={2} uploadContext={uploadContext} />
                  );

                case "tiptap_h3":
                  return (
                    <TTTitleLine value={currentValue} onChange={(html) => handleFieldChange(field.name, html)} headingLevel={3} uploadContext={uploadContext} />
                  );

              case "tiptap_portfolio":
                  return (
                      <TTPortfolio
                          value={currentValue}
                          onChange={(html) => handleFieldChange(field.name, html)}
                          showActionButtons={false}
                          onSaveDraft={() => { }}
                          onPublish={() => { }}
                          uploadContext={uploadContext}
                      />
                  );
              case 'datetime-local': // Handle the new Date/Time type
                  return (
                      <div key={field.Forms_FieldID} style={{ width: field.Width || '100%' }}>
                          <label className="label">
                              <span className="label-text">{field.Label}</span>
                          </label>
                          <input
                              type={field.Type} // This will pass 'url' or 'datetime-local' directly
                              placeholder={field.Placeholder}
                              className={field.ClassName || 'input input-bordered w-full'}
                              required={field.IsRequired}
                              name={field.Name}
                              pattern={field.RegexValidationPattern}
                              value={currentValue || ""}
                              onChange={(e) => {
                                  const val = e && e.target ? e.target.value : e;
                                  handleFieldChange(field.name, val);
                              }}
                          />
                      </div>
                  );
            // Handle other common input types
            default:
              if (isLongContentField) {
                return (
                  <TTArticleGallery
                      value={currentValue}
                      onChange={(html) => handleFieldChange(field.name, html)}
                      onSubmit={() => { }}
                      onCancel={() => { }}
                      minHeight={field.height || field.Height}
                      uploadContext={uploadContext}
                  />
                );
              }

              return (
                <input
                  {...sharedAttributes}
                  type={normalizedType || "text"}
                  style={{ width: field.Width || '100%' }}
                />
              );
          }
        })()}
      </div>
    );
  };

  // If metadata is missing, show an error message
  if (!metadata) {
    return (
      <div className="p-4 bg-base-200 rounded-lg">
        <div className="text-center text-gray-500" role="alert">
          <p>No form configuration available. Please check the API response or configuration.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 bg-base-200 rounded-lg">
      <form 
        className="space-y-4" 
        onSubmit={handleSubmit} 
        aria-label={metadata.h1 || "Dynamic form"}
        noValidate
      >
        {/* Display headers if not disabled */}
        {props.displayHeaders !== false && metadata.h1 && (
          <div className="mb-4">
            <h1 className="text-2xl font-bold">{metadata.h1}</h1>
            {metadata.h2 && <h2 className="text-xl">{metadata.h2}</h2>}
            {metadata.h3 && <h3 className="text-lg">{metadata.h3}</h3>}
            {metadata.formBody && <div>{metadata.formBody}</div>}
          </div>
        )}
        
        {/* Render form fields */}
        {orderedFields.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {orderedFields.map((field, index) => renderField(field, index))}
          </div>
        )}

        {props.renderBeforeSubmit?.(formValues, isSubmitting)}

        {/* Submit button and error message placement */}
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <button 
            type="submit" 
            className="btn btn-primary" 
            aria-label={effectiveRequestType === "add" ? "Add" : effectiveRequestType === "update" ? "Update" : "Submit"}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <span className="loading loading-spinner loading-sm"></span>
                Processing...
              </>
            ) : (
              effectiveRequestType === "add" ? "Add" : 
              effectiveRequestType === "update" ? "Update" : 
              "Submit"
            )}
          </button>
          
          {/* Error message right beside the submit button */}
          {formError && (
            <div className="alert alert-error p-2 md:flex-1" role="alert">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span className="text-sm md:text-base">{formError}</span>
            </div>
          )}
        </div>
      </form>
      
      {/* Debug info showing session/user data in development */}
      {process.env.NODE_ENV === 'development' && (
        <div className="mt-4 border-t pt-4 text-xs text-gray-500">
          <details>
            <summary className="cursor-pointer">User Data Being Submitted</summary>
            <pre suppressHydrationWarning className="mt-2 bg-base-300 text-base-content p-2 rounded overflow-x-auto">
              {JSON.stringify(session?.user || { anonymous: true, browser: browserInfo || "Loading browser info..." }, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}

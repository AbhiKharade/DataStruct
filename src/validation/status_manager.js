/**
 * Status Manager
 * Determines final validation status based on errors and warnings.
 */

export const determineValidationStatus = (errors = [], warnings = []) => {
    if (errors && errors.length > 0) {
        return "FAILED";
    }

    if (warnings && warnings.length > 0) {
        return "WARNING";
    }

    return "PASSED";
};

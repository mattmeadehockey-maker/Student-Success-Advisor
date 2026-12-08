/** localStorage key for whether the Gradebook's Courses tab's GPA section is shown ("shown") or hidden ("hidden"). */
export const GPA_STORAGE_KEY = "gpa-section";

/** Fired on window when the GPA section is hidden or shown, so the toggle's state follows. */
export const GPA_EVENT = "gpa-section-change";

/** Applies the saved choice before first paint (the root layout runs it), so a hidden section never flashes open. */
export const restoreGpaScript = `try{if(localStorage.getItem(${JSON.stringify(GPA_STORAGE_KEY)})==="hidden")document.documentElement.dataset.gpa="hidden"}catch(e){}`;

/**
 * Click-to-close guard for protocol-editor modal backdrops.
 *
 * A text selection dragged from inside an input and released over the
 * backdrop produces a synthetic click whose target is the common ancestor
 * of the press and release points — the backdrop itself. Closing on it
 * would dismiss the modal mid-edit and discard typed text, so close only
 * when the press itself started on the backdrop.
 */
export function createModalBackdropCloseGuard(backdrop: HTMLElement): {
	onPointerDown: (e: { target: EventTarget | null }) => void;
	shouldCloseOnClick: (e: { target: EventTarget | null }) => boolean;
} {
	let pressStartedOnBackdrop = false;
	return {
		onPointerDown: (e) => {
			pressStartedOnBackdrop = e.target === backdrop;
		},
		shouldCloseOnClick: (e) => {
			if (!pressStartedOnBackdrop) return false;
			pressStartedOnBackdrop = false;
			return e.target === backdrop;
		},
	};
}

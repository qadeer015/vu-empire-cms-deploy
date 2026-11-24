import { PlaceholderManager } from "../../core/placeholderManager.mjs";

export class CRUDController {
    constructor(element) {
        this.element = element;
    }

    showSkeleton(target, type, options = {}) {
        if (target) PlaceholderManager.showSkeleton(target, type, options);
    }

    hideSkeleton(target) {
        if (target) PlaceholderManager.hideSkeleton(target);
    }
}

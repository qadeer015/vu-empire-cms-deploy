export class Loading {
    static activeLoaders = new WeakMap();

    static show(target) {
        if (!target || this.activeLoaders.has(target)) return;

        const loader = document.createElement('div');
        loader.className = 'loader';
        loader.setAttribute('role', 'status');
        loader.setAttribute('aria-label', 'Loading');
        loader.innerHTML = '<span class="spinner-border text-primary" aria-hidden="true"></span>';

        const originalPosition = target.style.position;
        if (!originalPosition || originalPosition === 'static') {
            target.style.position = 'relative';
        }

        target.appendChild(loader);
        this.activeLoaders.set(target, {
            loader,
            originalPosition,
            changedPosition: target.style.position !== originalPosition
        });
    }

    static hide(target) {
        const activeLoader = target && this.activeLoaders.get(target);
        if (!activeLoader) return;

        activeLoader.loader.remove();
        if (activeLoader.changedPosition) {
            target.style.position = activeLoader.originalPosition;
        }
        this.activeLoaders.delete(target);
    }
}

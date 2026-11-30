const reduce = matchMedia('(prefers-reduced-motion: reduce)');
export function modal(dialog) {
    let prior, point, timer;
    const viewport = window.visualViewport;
    function resize() {
        if (viewport)
            dialog.style.setProperty('--modal-height', viewport.height + 'px');
    }
    dialog.addEventListener('close', () => {
        clearTimeout(timer);
        dialog.classList.remove('closing');
        if (!point)
            return;
        document.body.classList.remove('modal-lock');
        document.body.style.removeProperty('--lock-top');
        document.body.style.removeProperty('--lock-left');
        viewport?.removeEventListener('resize', resize);
        if (prior?.isConnected)
            prior.focus({ preventScroll: true });
        window.scrollTo(...point);
        point = null;
    });
    return {
        open() {
            if (dialog.open)
                return;
            prior = document.activeElement;
            point = [scrollX, scrollY];
            document.body.style.setProperty('--lock-left', -point[0] + 'px');
            document.body.style.setProperty('--lock-top', -point[1] + 'px');
            document.body.classList.add('modal-lock');
            resize();
            viewport?.addEventListener('resize', resize);
            dialog.showModal();
        },
        close(immediate = false) {
            if (!dialog.open)
                return;
            if (immediate || reduce.matches) {
                dialog.close();
                return;
            }
            if (dialog.classList.contains('closing'))
                return;
            dialog.classList.add('closing');
            timer = setTimeout(() => dialog.close(), 175);
        }
    };
}

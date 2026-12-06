// jsdom leaves out browser APIs BoardUI's components call; these stand in.
Element.prototype.scrollIntoView = function scrollIntoView() {
  // jsdom lays nothing out, so there's nothing to scroll to.
};

// React Flow measures its nodes; jsdom has no layout, so these report nothing.
class NoResize {
  observe() {
    // Nothing is laid out, so nothing resizes.
  }
  unobserve() {
    // Nothing to stop watching.
  }
  disconnect() {
    // Nothing to let go of.
  }
}
// jsdom has neither; React Flow measures its nodes with both.
Object.assign(globalThis, { ResizeObserver: NoResize });

class Matrix {
  m22 = 1;
  constructor(transform?: string) {
    const scale = /scale\(([\d.]+)\)/.exec(transform ?? "");
    if (scale) this.m22 = Number(scale[1]);
  }
}
Object.assign(globalThis, { DOMMatrixReadOnly: Matrix });

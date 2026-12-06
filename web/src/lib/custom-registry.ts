const modules = import.meta.glob<{ default: any }>("../custom/*.astro", { eager: true });

export const customComponents = Object.fromEntries(
  Object.entries(modules).map(([filePath, module]) => {
    const componentId = filePath.split("/").pop()?.replace(/\.astro$/, "");
    if (!componentId || !/^[a-z][a-z0-9-]*$/.test(componentId)) {
      throw new Error(`Custom component filename is invalid: ${filePath}`);
    }
    return [componentId, module.default];
  }),
);

"use client";
import { cloneElement, useEffect, useRef, useState, type ComponentProps, type PointerEvent, type ReactElement, type ReactNode } from "react";
import { flushSync } from "react-dom";

export type MenuModule = typeof import("./dropdown-menu");

// The drop-down code (Radix: positioning, focus handling, typeahead) is about a fifth of a page's JavaScript, yet a
// menu is only opened now and then. It is fetched once and shared by every menu on the page: when the browser is idle
// after the page is shown, or as soon as someone points at, focuses or touches a menu button.
let loaded: MenuModule | null = null;
let loading: Promise<MenuModule> | null = null;
const loadMenu = () => (loading ??= import("./dropdown-menu").then((module) => (loaded = module)));

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number, cancelIdleCallback?: (id: number) => void };

/**
 * A drop-down menu whose code loads on demand. Until it has loaded, `trigger` is shown as a plain button that looks
 * the same; a press on it opens the menu as soon as the code is there.
 *
 * The plain button is only swapped for the real menu button when no press can be split between the two: when the
 * browser is idle and the pointer is elsewhere, when a mouse moves off it, or by the click itself (which then opens
 * the menu). Swapping mid-tap would lose the tap on phones.
 */
const LazyDropdownMenu = ({ trigger, items, contentProps, onOpenChange }: {
    trigger: ReactElement,
    items: (menu: MenuModule) => ReactNode,
    contentProps?: ComponentProps<MenuModule["DropdownMenuContent"]>,
    onOpenChange?: (open: boolean) => void,
}) => {
    const [menu, setMenu] = useState<MenuModule | null>(() => loaded);
    const [openOnLoad, setOpenOnLoad] = useState(false);
    const [focusOnLoad, setFocusOnLoad] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const hovered = useRef(false);
    const pressed = useRef(false);

    // show the real menu button in place of the plain one, in one go, keeping keyboard focus where it was
    const swap = (module: MenuModule, open: boolean) => {
        const hadFocus = document.activeElement === buttonRef.current;
        flushSync(() => {
            setOpenOnLoad(open);
            setFocusOnLoad(hadFocus);
            setMenu(module);
        });
        if (open) onOpenChange?.(true);
    };

    useEffect(() => {
        if (menu) return;
        let cancelled = false;
        const whenIdle = () => void loadMenu().then((module) => {
            if (!cancelled && !hovered.current && !pressed.current) swap(module, false);
        });
        const w = window as IdleWindow;
        if (w.requestIdleCallback) {
            const id = w.requestIdleCallback(whenIdle, { timeout: 4000 });
            return () => { cancelled = true; w.cancelIdleCallback?.(id); };
        }
        const timer = setTimeout(whenIdle, 1500);
        return () => { cancelled = true; clearTimeout(timer); };
        // swap only reads refs and stable setters
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [menu]);

    useEffect(() => {
        if (menu && focusOnLoad) triggerRef.current?.focus();
    }, [menu, focusOnLoad]);

    if (!menu) {
        const prefetch = () => void loadMenu();
        return cloneElement(trigger, {
            ref: buttonRef,
            "aria-haspopup": "menu",
            "aria-expanded": false,
            onPointerEnter: () => { hovered.current = true; prefetch(); },
            // a mouse moving off is a safe moment; a finger lifting is not (its click is still to come)
            onPointerLeave: (event: PointerEvent) => {
                hovered.current = false;
                if (event.pointerType === "mouse" && loaded && !pressed.current) swap(loaded, false);
            },
            onPointerDown: () => { pressed.current = true; },
            onPointerCancel: () => { pressed.current = false; },
            onFocus: prefetch,
            onTouchStart: prefetch,
            onClick: () => {
                pressed.current = false;
                if (loaded) swap(loaded, true);
                else {
                    setOpenOnLoad(true);
                    void loadMenu().then((module) => swap(module, true));
                }
            },
        });
    }

    const { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent } = menu;
    return (
        <DropdownMenu defaultOpen={openOnLoad} onOpenChange={onOpenChange}>
            <DropdownMenuTrigger asChild ref={triggerRef}>{trigger}</DropdownMenuTrigger>
            <DropdownMenuContent {...contentProps}>{items(menu)}</DropdownMenuContent>
        </DropdownMenu>
    );
}

export default LazyDropdownMenu;

// @vitest-environment jsdom
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Autocomplete, AutocompleteItem, Modal, ModalBody, ModalContent, ModalHeader } from '@/components/ui/compat';

afterEach(cleanup);

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : /\.(jsx?|tsx?)$/.test(d.name) ? [path.join(dir, d.name)] : []);

describe('design tokens', () => {
    it('defines a --color-* token for every semantic color utility used in src', () => {
        const css = fs.readFileSync(path.join(SRC, 'index.css'), 'utf8');
        const names = ['primary', 'danger', 'destructive', 'success', 'warning', 'muted-foreground', 'border', 'card', 'popover', 'foreground', 'background'];
        const used = new Set();
        for (const file of walk(SRC)) {
            const text = fs.readFileSync(file, 'utf8');
            for (const n of names) if (new RegExp(`\\b(bg|text|border|ring|fill|stroke)-${n}\\b`).test(text)) used.add(n);
        }
        const missing = [...used].filter((n) => !css.includes(`--color-${n}:`));
        expect(missing).toEqual([]);
    });
});

const items = Array.from({ length: 12 }, (_, i) => (
    <AutocompleteItem key={`c${i}`} textValue={`Category ${i}`}>{`Category ${i}`}</AutocompleteItem>
));

describe('Autocomplete inside Modal', () => {
    it('does not auto-open its list when the modal opens', () => {
        render(
            <Modal isOpen onOpenChange={() => {}}>
                <ModalContent><ModalHeader>New</ModalHeader><ModalBody>
                    <Autocomplete aria-label="category" selectedKey={null} onSelectionChange={() => {}}>{items}</Autocomplete>
                </ModalBody></ModalContent>
            </Modal>,
        );
        expect(screen.queryByRole('listbox')).toBeNull();
    });

    it('keeps wheel events on the list away from the dialog scroll lock', () => {
        render(
            <Modal isOpen onOpenChange={() => {}}>
                <ModalContent><ModalHeader>New</ModalHeader><ModalBody>
                    <Autocomplete aria-label="category" selectedKey={null} onSelectionChange={() => {}}>{items}</Autocomplete>
                </ModalBody></ModalContent>
            </Modal>,
        );
        fireEvent.click(screen.getByRole('combobox', { name: 'category' }));
        const lock = vi.fn();
        document.addEventListener('wheel', lock);
        fireEvent.wheel(screen.getByRole('listbox'), { deltaY: 100 });
        document.removeEventListener('wheel', lock);
        expect(lock).not.toHaveBeenCalled();
    });
});

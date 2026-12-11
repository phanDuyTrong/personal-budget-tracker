import React, { useEffect, useState } from 'react';
import { PlusIcon, PencilIcon, TrashIcon, UsersIcon, EnvelopeIcon, PhoneIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { useContacts, useContactMutations } from '@/features/contacts/hooks';
import { Modal, Button, Input, Field, Skeleton, EmptyState, ConfirmModal, PageHeader, Panel, Tile, ViewToggle, useViewMode } from '@/components/ui';
import { useToast } from '@/components/ui/useToast';
import { useT } from '@/hooks/useTranslation';

function ContactModal({ open, onClose, contact }) {
    const isEdit = !!contact;
    const buildFormState = React.useCallback(() => (
        isEdit
            ? { name: contact.name, email: contact.email || '', phone: contact.phone || '' }
            : { name: '', email: '', phone: '' }
    ), [contact, isEdit]);
    const [form, setForm] = useState(buildFormState);
    const { create, update } = useContactMutations();
    const toast = useToast();
    const t = useT();

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            if (isEdit) await update.mutateAsync({ id: contact.id, ...form });
            else await create.mutateAsync(form);
            toast(t(isEdit ? 'contacts.updated' : 'contacts.added'), 'success');
            onClose();
        } catch (err) { toast(err.message || t('contacts.saveError'), 'error'); }
    };

    useEffect(() => {
        setForm(buildFormState());
    }, [buildFormState]);

    return (
        <Modal open={open} onClose={onClose} title={isEdit ? t('contacts.editTitle') : t('contacts.addTitle')}>
            <form onSubmit={handleSubmit} className="pb-4 space-y-4">
                <Field label={t('contacts.fullName')}>
                    <Input placeholder={t('contacts.namePlaceholder')} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
                </Field>
                <div className="grid grid-cols-2 gap-4">
                    <Field label={t('contacts.emailOptional')}>
                        <Input type="email" placeholder="john@example.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
                    </Field>
                    <Field label={t('contacts.phoneOptional')}>
                        <Input type="tel" placeholder="+1 234 567 8900" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} />
                    </Field>
                </div>
                <div className="flex justify-end gap-2 border-t border-border pt-4">
                    <Button type="button" variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
                    <Button type="submit" loading={create.isPending || update.isPending}>{isEdit ? t('common.saveChanges') : t('contacts.addContact')}</Button>
                </div>
            </form>
        </Modal>
    );
}

export function Contacts() {
    const [modal, setModal] = useState(null); // null | 'new' | contact object
    const [confirmDel, setConfirmDel] = useState(null);
    const [search, setSearch] = useState('');
    const [viewMode, setViewMode] = useViewMode('contacts');

    const { data: contacts = [], isLoading } = useContacts();
    const { remove } = useContactMutations();
    const toast = useToast();
    const t = useT();

    const handleDelete = async (contact) => {
        try {
            await remove.mutateAsync(contact.id);
            toast(t('contacts.deleted'), 'success');
        } catch (err) { toast(err?.message || t('contacts.deleteError'), 'error'); }
        setConfirmDel(null);
    };

    const filteredContacts = contacts.filter(c =>
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        (c.email && c.email.toLowerCase().includes(search.toLowerCase())) ||
        (c.phone && c.phone.includes(search))
    );

    const reveal = 'transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100';
    const initial = (c) => c.name.charAt(0).toUpperCase();
    const actions = (contact) => (
        <div className={`flex shrink-0 gap-0.5 ${reveal}`}>
            <button type="button" aria-label={t('wallets.editNamed', { name: contact.name })} title={t('common.edit')} onClick={() => setModal(contact)} className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <PencilIcon className="h-4 w-4" />
            </button>
            <button type="button" aria-label={t('wallets.deleteNamed', { name: contact.name })} title={t('common.delete')} onClick={() => setConfirmDel(contact)} className="flex h-8 w-8 items-center justify-center rounded-full text-destructive transition-colors hover:bg-destructive/10">
                <TrashIcon className="h-4 w-4" />
            </button>
        </div>
    );
    const details = (contact) => [contact.email, contact.phone].filter(Boolean).join(' · ') || t('contacts.noDetails');

    return (
        <div className="space-y-6">
            <PageHeader
                title={t('contacts.title')}
                subtitle={t('contacts.subtitle')}
                actions={<Button onClick={() => setModal('new')}><PlusIcon className="h-4 w-4" /> {t('contacts.newContact')}</Button>}
            />

            {isLoading ? (
                <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {Array(6).fill(0).map((_, i) => <Skeleton key={i} className="h-32 rounded-[22px]" />)}
                </div>
            ) : contacts.length === 0 ? (
                <Tile>
                    <EmptyState icon={UsersIcon} title={t('contacts.emptyTitle')}
                        description={t('contacts.emptyDesc')}
                        action={<Button onClick={() => setModal('new')}><PlusIcon className="h-4 w-4" /> {t('contacts.addFirst')}</Button>} />
                </Tile>
            ) : (
                <Panel
                    title={t(contacts.length === 1 ? 'contacts.countOne' : 'contacts.count', { n: contacts.length })}
                    subtitle={t('contacts.listSub')}
                    actions={<ViewToggle value={viewMode} onChange={setViewMode} />}
                >
                    <div className="mb-3 sm:max-w-sm">
                        <Input placeholder={t('contacts.searchPlaceholder')} value={search} onChange={e => setSearch(e.target.value)} startContent={<MagnifyingGlassIcon className="h-4 w-4 text-muted-foreground" />} aria-label={t('contacts.searchLabel')} />
                    </div>
                    {filteredContacts.length === 0 ? (
                        <Tile><p className="py-6 text-center text-sm text-muted-foreground">{t('contacts.noMatch', { q: search })}</p></Tile>
                    ) : viewMode === 'list' ? (
                        <Tile className="!p-0 overflow-hidden">
                            <ul className="divide-y divide-border">
                                {filteredContacts.map(contact => (
                                    <li key={contact.id} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 sm:px-5">
                                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-3 text-sm font-semibold text-primary">{initial(contact)}</span>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-medium">{contact.name}</p>
                                            <p className="truncate text-xs text-muted-foreground">{details(contact)}</p>
                                        </div>
                                        {actions(contact)}
                                    </li>
                                ))}
                            </ul>
                        </Tile>
                    ) : (
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            {filteredContacts.map(contact => (
                                <Tile key={contact.id} className="group flex flex-col gap-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-3 font-semibold text-primary">{initial(contact)}</span>
                                            <h3 className="truncate font-medium">{contact.name}</h3>
                                        </div>
                                        {actions(contact)}
                                    </div>
                                    <div className="mt-auto space-y-1 text-sm text-muted-foreground">
                                        {contact.email && <p className="flex items-center gap-2 truncate" title={contact.email}><EnvelopeIcon className="h-4 w-4 shrink-0" />{contact.email}</p>}
                                        {contact.phone && <p className="flex items-center gap-2 truncate"><PhoneIcon className="h-4 w-4 shrink-0" />{contact.phone}</p>}
                                        {!contact.email && !contact.phone && <p className="text-xs">{t('contacts.noDetails')}</p>}
                                    </div>
                                </Tile>
                            ))}
                        </div>
                    )}
                </Panel>
            )}

            {modal && (
                <ContactModal open onClose={() => setModal(null)} contact={modal === 'new' ? null : modal} />
            )}
            <ConfirmModal
                open={!!confirmDel}
                title={t('categories.deleteNamed', { name: confirmDel?.name })}
                description={t('contacts.deleteDesc')}
                onConfirm={() => handleDelete(confirmDel)}
                onCancel={() => setConfirmDel(null)}
            />
        </div>
    );
}

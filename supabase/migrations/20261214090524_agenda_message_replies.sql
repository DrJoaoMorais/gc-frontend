alter table public.agenda_messages add column reply_to uuid references public.agenda_messages(id);
create unique index agenda_message_single_reply on public.agenda_messages(reply_to) where reply_to is not null;
grant insert (reply_to) on public.agenda_messages to authenticated;

-- One conversation has one current message. A failed insert also rolls back the update.
create function agenda_private.link_reply() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.reply_to is not null then
    update public.agenda_messages
       set status = 'resolved'
     where id = new.reply_to and clinic_id = new.clinic_id
       and patient_id is not distinct from new.patient_id
       and author_id = new.recipient_id and recipient_id = new.author_id
       and new.author_id = auth.uid() and status = 'pending';
    if not found then
      raise exception 'Esta mensagem já foi tratada ou não está disponível.';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function agenda_private.link_reply() from public, anon, authenticated;
create trigger agenda_link_reply before insert on public.agenda_messages
for each row execute function agenda_private.link_reply();

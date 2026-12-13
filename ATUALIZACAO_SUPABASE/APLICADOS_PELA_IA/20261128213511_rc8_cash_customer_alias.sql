-- A referência a customers usava o mesmo nome do registro de sessão de caixa.
-- Reutiliza a definição instalada, inclusive atributos, verificações de acesso e demais operações.
do $migration$
declare
  definition text := pg_catalog.pg_get_functiondef('private.finance_command(text,jsonb)'::regprocedure);
  previous_ref constant text := $ref$from public.customers c where c.unit_id=u and c.id=(p->>'customer_id')::uuid and c.active$ref$;
  corrected_ref constant text := $ref$from public.customers cash_customer where cash_customer.unit_id=u and cash_customer.id=(p->>'customer_id')::uuid and cash_customer.active$ref$;
begin
  if strpos(definition, previous_ref) = 0 and strpos(definition, corrected_ref) > 0 then
    return;
  end if;
  if length(definition) - length(replace(definition, previous_ref, '')) <> length(previous_ref)
     or strpos(definition, corrected_ref) > 0 then
    raise exception 'RC8: verifique a versão instalada de private.finance_command antes de atualizar o caixa';
  end if;
  execute replace(definition, previous_ref, corrected_ref);
end
$migration$;

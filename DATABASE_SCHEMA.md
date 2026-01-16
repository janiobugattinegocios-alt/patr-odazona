# Esquema do Banco de Dados - O Patrão

Este documento descreve a estrutura do banco de dados criada no Supabase para a plataforma "O Patrão".

## 1. Tabelas Principais

### `ingredients` (Ingredientes)
Armazena o inventário de matéria-prima.
*   **id**: UUID (PK)
*   **name**: Nome do ingrediente
*   **stock_level**: Quantidade atual em estoque
*   **unit**: Unidade (`kg`, `g`, `l`, `ml`, `un`)
*   **min_stock_level**: Nível mínimo para alerta
*   **cost_per_unit**: Custo por unidade
*   **icon**: Ícone/Emoji

### `products` (Produtos)
Itens disponíveis para venda.
*   **id**: UUID (PK)
*   **name**: Nome do produto
*   **sale_price**: Preço de venda
*   **monthly_sales_estimate**: Estimativa de vendas
*   **sales_count**: Contador de vendas (para ranking)
*   **image**: URL da imagem

### `recipes` (Receitas)
Relacionamento entre Produtos e Ingredientes (Ficha Técnica).
*   **product_id**: FK -> `products.id`
*   **ingredient_id**: FK -> `ingredients.id`
*   **quantity**: Quantidade necessária
*   **unit**: Unidade de medida na receita

### `transactions` (Transações)
Registro central de todas as movimentações financeiras.
*   **id**: UUID (PK)
*   **type**: (`INCOME`, `EXPENSE`)
*   **amount**: Valor da transação
*   **description**: Descrição
*   **date**: Data da transação
*   **category**: Categoria (ex: 'waste', 'marketing')
*   **channel**: Canal de venda (`BALCAO`, `TUPUCA_MANO`, `WHATSAPP`)
*   **product_id**: (Opcional) Referência ao produto vendido
*   **cost_per_product**: CMV no momento da venda

## 2. Recursos Humanos

### `employees` (Funcionários)
*   **id**: UUID (PK)
*   **name**: Nome
*   **document_id**: Nº Documento
*   **role**: Cargo
*   **base_salary**: Salário Base
*   **phone**: Telefone

### `salary_payments` (Pagamentos)
*   **employee_id**: FK -> `employees.id`
*   **amount**: Valor líquido pago
*   **payment_date**: Data do pagamento

### `absences` (Faltas)
*   **employee_id**: FK -> `employees.id`
*   **date**: Data da falta
*   **reason**: Motivo

### `profiles` (Perfis de Acesso)
*   **id**: UUID (PK, FK -> `auth.users.id`)
*   **name**: Nome de exibição
*   **role**: Função (`admin`, `manager`, `staff`, `chef`)
*   **avatar_url**: Foto do perfil

### `suppliers` (Fornecedores)
*   **id**: UUID (PK)
*   **name**: Nome da empresa
*   **contact_name**: Nome do contato
*   **phone**: Telefone
*   **category**: Categoria
*   **address**: Endereço


## 3. Gestão e Metas

### `fixed_costs` (Custos Fixos)
Registro histórico mensal dos custos operacionais.
*   **period**: Data de referência (mês)
*   **rent, salaries, utilities, software, marketing**...

### `sales_goals` (Metas)
*   **type**: (`DAILY`, `MONTHLY`, `CUSTOM`)
*   **amount**: Valor da meta
*   **start_date / end_date**: Período de vigência

## Enums Criados
*   **unit_type**: `kg, g, l, ml, un`
*   **transaction_type**: `INCOME, EXPENSE`
*   **sales_channel**: `BALCAO, TUPUCA_MANO, WHATSAPP`
*   **goal_type**: `DAILY, MONTHLY, CUSTOM`
## Enums Criados
*   **unit_type**: `kg, g, l, ml, un`
*   **transaction_type**: `INCOME, EXPENSE`
*   **sales_channel**: `BALCAO, TUPUCA_MANO, WHATSAPP`
*   **goal_type**: `DAILY, MONTHLY, CUSTOM`


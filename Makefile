.DEFAULT_GOAL := help
.PHONY: help up build status smoke logs down dev-db dev-db-stop migrate test

STACK := scripts/local-stack.sh
DEV := docker compose -f docker-compose.dev.yml

help: ## Mostra os comandos
	@awk -F ':.*## ' '/^[a-z-]+:.*## /{printf "%-14s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

up: ## Constrói e sobe a stack local completa
	$(STACK) up

build: ## Constrói as imagens da stack local
	$(STACK) build

status: ## Mostra os serviços da stack local
	$(STACK) status

smoke: ## Testa a stack local de ponta a ponta
	$(STACK) smoke

logs: ## Acompanha os logs da stack local
	$(STACK) logs

down: ## Para a stack local e mantém os dados
	$(STACK) down

dev-db: ## Sobe PostgreSQL e Redis para desenvolvimento no host
	$(DEV) up --detach --wait

dev-db-stop: ## Para PostgreSQL e Redis de desenvolvimento
	$(DEV) down

migrate: ## Aplica as migrações em DATABASE_URL
	pnpm run migrate

test: ## Executa os testes unitários e dos serviços
	pnpm run test
	pnpm run test:services

清理数据库
docker compose exec postgres psql -U skillshub -d skillshub -c 'DELETE FROM "RawSkillData"; DELETE FROM "ScrapedSkill"; DELETE FROM "ScrapeJob";' 2>&1

启动数据库UI
npx prisma studio
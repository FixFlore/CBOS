ALTER TABLE `products` ADD `door_spec_json` text;
--> statement-breakpoint
-- What kind of door each model is (Ciao Berto door catalogue, as used by the ciaoberto.hu door
-- configurator, 2026-10-05; ADR-030 amendment 2026-10-07). Doors not listed stay NULL (plain
-- single solid door). Data only, no prices.
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true}' WHERE `category` = 'door' AND upper(`name`) = 'RIGA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'INFINITE';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true}' WHERE `category` = 'door' AND upper(`name`) = 'LYSANDRE';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"flush":true,"origOnly":true}' WHERE `category` = 'door' AND upper(`name`) = 'ENIGMA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"nat":"right"}' WHERE `category` = 'door' AND upper(`name`) = 'ASPEN';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'CLASSIC';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"nat":"right"}' WHERE `category` = 'door' AND upper(`name`) = 'CLASSIC 2';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'LINEA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'OZZO';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":"i"}' WHERE `category` = 'door' AND upper(`name`) = 'BELLA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'STYLE';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'NARA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true}' WHERE `category` = 'door' AND upper(`name`) = 'CRAFT';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'ONDA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":"s","glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'SLIDE';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'DOVE';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true,"nat":"right"}' WHERE `category` = 'door' AND upper(`name`) = 'HAZELNUT';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":"i","top":true}' WHERE `category` = 'door' AND upper(`name`) = 'RAIN';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'PASSION';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'DREAM';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"nat":"right"}' WHERE `category` = 'door' AND upper(`name`) = 'DREAM 2';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'SILVER';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'BETA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'MERANO';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'VALENCIA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'MOSAIC';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":2,"glass":"i"}' WHERE `category` = 'door' AND upper(`name`) = 'MAISON';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":2,"glass":"i"}' WHERE `category` = 'door' AND upper(`name`) = 'SIMPLE';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":"i"}' WHERE `category` = 'door' AND upper(`name`) = 'ICON';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":"f"}' WHERE `category` = 'door' AND upper(`name`) = 'VISION';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":"f"}' WHERE `category` = 'door' AND upper(`name`) = 'LIVIA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true}' WHERE `category` = 'door' AND upper(`name`) = 'CASA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true}' WHERE `category` = 'door' AND upper(`name`) = 'CASA L';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":"f"}' WHERE `category` = 'door' AND upper(`name`) = 'ABSTRACT';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true}' WHERE `category` = 'door' AND upper(`name`) = 'CASTELLO';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true}' WHERE `category` = 'door' AND upper(`name`) = 'TERRAZZO';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'CONCEPT';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":"i","top":true,"nat":"right"}' WHERE `category` = 'door' AND upper(`name`) = 'QUATRO';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1.5,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'MARINERO';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1.5,"glass":"i"}' WHERE `category` = 'door' AND upper(`name`) = 'MONDRIAN';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'VENTURA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'PLATINUM';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":"i","nat":"right"}' WHERE `category` = 'door' AND upper(`name`) = 'FUTURA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"nat":"right"}' WHERE `category` = 'door' AND upper(`name`) = 'DIAMOND';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true}' WHERE `category` = 'door' AND upper(`name`) = 'EXCLUSIVE';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true,"nat":"right"}' WHERE `category` = 'door' AND upper(`name`) = 'PREMIUM';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":"i","origOnly":true}' WHERE `category` = 'door' AND upper(`name`) = 'LUMINA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":"f"}' WHERE `category` = 'door' AND upper(`name`) = 'SONATA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'ZENITH';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"veneer":true}' WHERE `category` = 'door' AND upper(`name`) = 'AVANTI';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'INFINITE L';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"nat":"right"}' WHERE `category` = 'door' AND upper(`name`) = 'NOVARA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":2,"glass":"i","origOnly":true}' WHERE `category` = 'door' AND upper(`name`) = 'ELITANO';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":2,"glass":"i"}' WHERE `category` = 'door' AND upper(`name`) = 'SAVONA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'CORTINA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'MOREA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0,"entry":true}' WHERE `category` = 'door' AND upper(`name`) = 'VOLTERO';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1,"glass":0}' WHERE `category` = 'door' AND upper(`name`) = 'RENOVA';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":1.5,"glass":"i"}' WHERE `category` = 'door' AND upper(`name`) = 'OCTANE';
--> statement-breakpoint
UPDATE `products` SET `door_spec_json` = '{"leaf":2,"glass":"i","origOnly":true}' WHERE `category` = 'door' AND upper(`name`) = 'SERAPHINE';
